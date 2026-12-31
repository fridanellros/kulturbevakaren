import { and, asc, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { getSwitchedOff } from "@/lib/sources/account-sources";
import type { Db } from "@/lib/db/client";
import { events, people, personEvents } from "@/lib/db/schema";
import type { MatchReason } from "@/lib/events/criteria";
import { stockholmToday } from "@/lib/events/dates";
import { readWithoutModel } from "./free-text";

/** An event as the person's events screen shows it. */
export interface EventCard {
  eventId: number;
  title: string;
  venueName: string | null;
  /** A page about the event, preferably the venue's own. */
  url: string | null;
  /** Where tickets are sold, when known. */
  ticketUrl: string | null;
  /** The next day it is on, YYYY-MM-DD. */
  date: string;
  /** New at the latest visit that brought news: the "Nya" tab. */
  isNew: boolean;
  /** Why it matches, e.g. "Följer Nils Landgren" or "barnteater, balett". */
  why: string;
  /** One sentence in our own words, or null when none is written. */
  oneLiner: string | null;
  /** Whose text the one-liner was adapted from, when their licence asks for credit. */
  textBy: string | null;
  saved: boolean;
  /**
   * The last day, YYYY-MM-DD, of a run without single performances (an
   * exhibition, a season); null for a single day or set performances.
   */
  until: string | null;
  /** A run that is already on: shown after the dated events. */
  ongoing: boolean;
}

/**
 * Sources whose texts are under CC BY 4.0, which asks for credit and a note
 * that the text was changed. A one-liner from another venue's text is ours.
 */
const CREDITED_TEXTS: Record<string, string> = {
  "visit-stockholm": "Stockholm Business Region AB (Visit Stockholm)",
};

/** What the person's search is based on, shown above their events. */
export interface SearchLine {
  /** The interests' labels, those the person's types allow. */
  lookingFor: string[];
  age: string;
  when: string;
  avoid: string[];
}

export interface PersonEventsView {
  person: { id: number; name: string };
  search: SearchLine;
  /** Matches a followed name ("Följer"). */
  follows: EventCard[];
  /** Matches only interests ("Passar intressen"). */
  interests: EventCard[];
  /** Matches a follow outside the person's region, when they want those. */
  elsewhere: EventCard[];
}

/** A person that belongs to the user, or nothing. */
function ownPerson(userId: string, personId: number) {
  return and(eq(people.id, personId), eq(people.userId, userId));
}

/**
 * The person's events that have not ended, soonest first, grouped by why they
 * match. Null when the person does not exist or belongs to someone else.
 */
export async function getPersonEvents(
  db: Db,
  userId: string,
  personId: number,
  now: Date,
): Promise<PersonEventsView | null> {
  const [person] = await db
    .select({
      id: people.id,
      name: people.name,
      freeText: people.freeText,
      interests: people.interests,
      reading: people.reading,
      eventsViewedAt: people.eventsViewedAt,
      newSince: people.newSince,
    })
    .from(people)
    .where(ownPerson(userId, personId));
  if (!person) return null;
  // People saved before step 14 were read without the model.
  const reading = person.reading ?? readWithoutModel(person.freeText).reading;
  const search: SearchLine = {
    lookingFor: person.interests
      .filter((interest) =>
        interest.types.some((type) => !reading.skipTypes?.includes(type)),
      )
      .map((interest) => interest.label),
    age: reading.age,
    when: reading.when,
    avoid: reading.avoid,
  };

  const today = stockholmToday(now);
  const switchedOff = await getSwitchedOff(db, userId);
  const rows = await db
    .select({
      eventId: events.id,
      title: events.title,
      venueName: events.venueName,
      url: events.url,
      ticketUrl: events.ticketUrl,
      source: events.source,
      oneLiner: events.oneLiner,
      startDate: events.startDate,
      endDate: events.endDate,
      performances: events.performances,
      reasons: personEvents.reasons,
      saved: personEvents.saved,
      firstSeenAt: personEvents.firstSeenAt,
    })
    .from(personEvents)
    .innerJoin(events, eq(events.id, personEvents.eventId))
    .where(
      and(
        eq(personEvents.personId, personId),
        gte(events.endDate, today),
        // Matches are kept for every source; the account's switched-off
        // sources are only left out of what is shown.
        notInArray(events.source, switchedOff),
      ),
    )
    .orderBy(asc(events.title));

  const boundary = newBoundary(
    person.eventsViewedAt,
    person.newSince,
    rows.map((row) => row.firstSeenAt),
  );
  const cards = rows
    .map((row) => {
      const until =
        row.performances.length === 0 && row.endDate > row.startDate
          ? row.endDate
          : null;
      return {
        card: {
          eventId: row.eventId,
          title: row.title,
          venueName: row.venueName,
          url: row.url,
          ticketUrl: row.ticketUrl,
          date: nextDate(row.startDate, row.performances, today, now),
          isNew: boundary === null || row.firstSeenAt > boundary,
          why: why(row.reasons),
          oneLiner: row.oneLiner,
          textBy: row.oneLiner ? (CREDITED_TEXTS[row.source] ?? null) : null,
          saved: row.saved,
          until,
          ongoing: until !== null && row.startDate <= today,
        },
        follows: row.reasons.some((reason) => reason.kind === "follows"),
        elsewhere: row.reasons.some((reason) => reason.elsewhere),
      };
    })
    .sort((a, b) => order(a.card).localeCompare(order(b.card)));
  return {
    person: { id: person.id, name: person.name },
    search,
    follows: cards.filter((c) => c.follows && !c.elsewhere).map((c) => c.card),
    interests: cards.filter((c) => !c.follows).map((c) => c.card),
    elsewhere: cards.filter((c) => c.elsewhere).map((c) => c.card),
  };
}

/**
 * What a match must be newer than to be new: the last visit, when matches
 * have come since it; else the boundary of the latest visit that brought
 * news. Null when everything is new (no visit yet). markEventsViewed stores
 * the same, so the Nya tab keeps its events until a fetch brings more.
 */
function newBoundary(
  viewedAt: Date | null,
  newSince: Date | null,
  firstSeen: Date[],
): Date | null {
  if (viewedAt === null) return null;
  if (firstSeen.some((seen) => seen > viewedAt)) return viewedAt;
  return newSince ?? viewedAt;
}

/** Dated events by their day, then what is already on by when it ends. */
function order(card: EventCard): string {
  return card.ongoing ? `1 ${card.until}` : `0 ${card.date}`;
}

/**
 * The next performance's day (performances are stored with Stockholm's
 * offset, so the first ten characters are its local date), else the last one
 * when every listed performance has been, else the first day, or today for
 * something already running.
 */
function nextDate(
  startDate: string,
  performances: string[],
  today: string,
  now: Date,
): string {
  const next = performances.find((start) => new Date(start) >= now);
  if (next) return next.slice(0, 10);
  // Every listed performance has been: the last one, not today.
  const last = [...performances].sort().at(-1);
  if (last) return last.slice(0, 10);
  return startDate > today ? startDate : today;
}

function why(reasons: MatchReason[]): string {
  const follows = reasons.filter((reason) => reason.kind === "follows");
  const list = (items: MatchReason[]) =>
    items
      .map((reason) =>
        reason.ageLimit
          ? `${reason.label} (från ${reason.ageLimit} år)`
          : reason.label,
      )
      .join(", ");
  const where = follows.find((reason) => reason.elsewhere)?.elsewhere;
  return follows.length > 0
    ? `Följer ${list(follows)}${where ? `, i ${where}` : ""}`
    : list(reasons);
}

/** Saves or unsaves an event (the star). False if it is not the user's match. */
export async function setSaved(
  db: Db,
  userId: string,
  personId: number,
  eventId: number,
  saved: boolean,
): Promise<boolean> {
  const owned = db
    .select({ id: people.id })
    .from(people)
    .where(ownPerson(userId, personId));
  const updated = await db
    .update(personEvents)
    .set({ saved })
    .where(
      and(
        inArray(personEvents.personId, owned),
        eq(personEvents.eventId, eventId),
      ),
    )
    .returning({ eventId: personEvents.eventId });
  return updated.length > 0;
}

/** Notes that the user has seen the person's events: what comes later is "new". */
export async function markEventsViewed(
  db: Db,
  userId: string,
  personId: number,
  now: Date,
): Promise<void> {
  // Postgres reads the old events_viewed_at in every SET expression.
  await db
    .update(people)
    .set({
      newSince: sql`CASE
        -- The first visit: everything was new, and stays so.
        WHEN people.events_viewed_at IS NULL THEN timestamptz 'epoch'
        WHEN EXISTS (
          SELECT 1 FROM person_events
          JOIN events ON events.id = person_events.event_id
          WHERE person_events.person_id = people.id
            AND events.end_date >= ${stockholmToday(now)}
            AND person_events.first_seen_at > people.events_viewed_at
            AND events.source NOT IN (
              SELECT source_id FROM switched_off_sources
              WHERE switched_off_sources.user_id = people.user_id
            )
        ) THEN people.events_viewed_at
        ELSE coalesce(people.new_since, people.events_viewed_at)
      END`,
      eventsViewedAt: now,
    })
    .where(ownPerson(userId, personId));
}
