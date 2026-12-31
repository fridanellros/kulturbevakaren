import { and, asc, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { getSwitchedOff } from "@/lib/sources/account-sources";
import type { Db } from "@/lib/db/client";
import { events, people, personEvents } from "@/lib/db/schema";
import type { MatchReason } from "@/lib/events/criteria";
import { stockholmToday } from "@/lib/events/dates";
import { groupDuplicates } from "@/lib/events/duplicates";
import { SOURCES } from "@/lib/sources/registry";
import { readWithoutModel } from "./free-text";

/** Sources that list others' venues: a venue's own listing is shown first. */
const PROMOTERS = new Set(
  SOURCES.filter((source) => source.promoter).map((source) => source.id),
);

/** The followed names a match is for, to tell one night from two. */
const followsOf = (reasons: MatchReason[]) =>
  reasons.filter((reason) => reason.kind === "follows").map((r) => r.label);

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
  /** The same night from other sources, shown as this card: the star saves them too. */
  alsoEventIds?: number[];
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
      city: events.city,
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
  // A night listed by two sources (a venue and a promoter) is one card.
  const groups = groupDuplicates(
    rows.map((row) => ({ ...row, follows: followsOf(row.reasons) })),
    PROMOTERS,
  );
  const cards = groups
    .map((group) => {
      const row = group[0]!;
      const others = group.slice(1);
      const reasons = [
        ...new Map(
          group
            .flatMap((member) => member.reasons)
            .map((reason) => [`${reason.kind} ${reason.label}`, reason]),
        ).values(),
      ];
      const told = group.find((member) => member.oneLiner) ?? row;
      const until =
        row.performances.length === 0 && row.endDate > row.startDate
          ? row.endDate
          : null;
      return {
        card: {
          eventId: row.eventId,
          title: row.title,
          venueName: row.venueName,
          url: row.url ?? others.find((member) => member.url)?.url ?? null,
          ticketUrl:
            group.find((member) => member.ticketUrl)?.ticketUrl ?? null,
          date: group
            .map((member) =>
              nextDate(member.startDate, member.performances, today, now),
            )
            .sort()[0]!,
          // New only when every listing is: another source's listing of
          // what was seen is no news.
          isNew: group.every(
            (member) => boundary === null || member.firstSeenAt > boundary,
          ),
          why: why(reasons),
          oneLiner: told.oneLiner,
          textBy: told.oneLiner ? (CREDITED_TEXTS[told.source] ?? null) : null,
          saved: group.some((member) => member.saved),
          until,
          ongoing: until !== null && row.startDate <= today,
          ...(others.length > 0
            ? { alsoEventIds: others.map((member) => member.eventId) }
            : {}),
        },
        follows: reasons.some((reason) => reason.kind === "follows"),
        elsewhere: reasons.some((reason) => reason.elsewhere),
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
  eventId: number | number[],
  saved: boolean,
): Promise<boolean> {
  const ids = Array.isArray(eventId) ? eventId : [eventId];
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
        inArray(personEvents.eventId, ids),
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

/**
 * How many of each of the user's people's matches are new since their last
 * visit, counted as the events screen shows them: a night listed by two
 * sources once, and only when both listings are new.
 */
export async function countNew(
  db: Db,
  userId: string,
  now: Date,
): Promise<Map<number, number>> {
  const switchedOff = await getSwitchedOff(db, userId);
  const rows = await db
    .select({
      personId: personEvents.personId,
      viewedAt: people.eventsViewedAt,
      source: events.source,
      title: events.title,
      city: events.city,
      startDate: events.startDate,
      performances: events.performances,
      reasons: personEvents.reasons,
      firstSeenAt: personEvents.firstSeenAt,
    })
    .from(personEvents)
    .innerJoin(events, eq(events.id, personEvents.eventId))
    .innerJoin(people, eq(people.id, personEvents.personId))
    .where(
      and(
        eq(people.userId, userId),
        gte(events.endDate, stockholmToday(now)),
        notInArray(events.source, switchedOff),
      ),
    )
    .orderBy(asc(events.title));
  const counts = new Map<number, number>();
  const byPerson = Map.groupBy(rows, (row) => row.personId);
  for (const [personId, matches] of byPerson) {
    const groups = groupDuplicates(
      matches.map((row) => ({ ...row, follows: followsOf(row.reasons) })),
      PROMOTERS,
    );
    counts.set(
      personId,
      groups.filter((group) =>
        group.every(
          (member) => !member.viewedAt || member.firstSeenAt > member.viewedAt,
        ),
      ).length,
    );
  }
  return counts;
}
