import { and, eq, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { events, people, personEvents } from "@/lib/db/schema";
import {
  defaultProfile,
  type Interest,
  matchReasons,
  type SearchCriteria,
} from "@/lib/events/criteria";
import { stockholmToday } from "@/lib/events/dates";
import type { EventType } from "@/lib/events/types";
import type { Reading } from "./free-text";

/** The parts of a person that decide what they see. */
export interface PersonSearch {
  follows: string[];
  followAliases?: Record<string, string[]>;
  interests: Interest[];
  giftDate: string | null;
  /** How the free text was read; null for people saved before step 14. */
  reading?: Reading | null;
  birthYear?: number | null;
  region?: string;
  followsElsewhere?: boolean;
}

/**
 * What one person wants: their types limit their interests (an interest whose
 * types are all off is dropped); follows match whatever the type. In gift
 * mode, only events that run on or after the gift date. What the reading of
 * the free text says to avoid stops interest matches.
 */
export function personCriteria(
  person: PersonSearch,
  now: Date,
): SearchCriteria {
  const today = stockholmToday(now);
  return {
    follows: person.follows,
    ...(Object.keys(person.followAliases ?? {}).length > 0
      ? { aliases: person.followAliases }
      : {}),
    interests: person.interests.flatMap((interest) => {
      const types = interest.types.filter(
        (type) => !person.reading?.skipTypes?.includes(type),
      );
      return types.length > 0 ? [{ ...interest, types }] : [];
    }),
    from: person.giftDate && person.giftDate > today ? person.giftDate : today,
    avoid: person.reading?.avoid ?? [],
    birthYear: person.birthYear,
    region: person.region,
    elsewhere: person.followsElsewhere,
  };
}

/**
 * One search for everyone, so each source is read once: every follow and
 * interest that someone wants, from today, avoiding nothing (what one person
 * avoids, another may want). The default profile while there are no people.
 */
export function combineCriteria(
  all: SearchCriteria[],
  now: Date,
): SearchCriteria {
  if (all.length === 0) return defaultProfile(now);
  const interests = new Map<string, Interest>();
  for (const interest of all.flatMap((criteria) => criteria.interests)) {
    const { label, types, words } = interest;
    interests.set(JSON.stringify({ label, types, words }), interest);
  }
  const aliases: Record<string, string[]> = {};
  for (const [name, spellings] of all.flatMap((criteria) =>
    Object.entries(criteria.aliases ?? {}),
  ))
    aliases[name] = [...new Set([...(aliases[name] ?? []), ...spellings])];
  return {
    follows: [...new Set(all.flatMap((criteria) => criteria.follows))],
    ...(Object.keys(aliases).length > 0 ? { aliases } : {}),
    interests: [...interests.values()],
    from: stockholmToday(now),
  };
}

/** The search for the fetch job: what all people want, oldest person first. */
export async function criteriaForEveryone(
  db: Db,
  now: Date,
): Promise<SearchCriteria> {
  const rows = await db.select().from(people).orderBy(people.id);
  return combineCriteria(
    rows.map((row) => personCriteria(row, now)),
    now,
  );
}

/**
 * Stores which events match each person (or only `personId`), with the
 * reasons. A match keeps when it was first seen and whether it is saved; one
 * that no longer matches is removed unless it is saved.
 */
export async function updateMatches(
  db: Db,
  now: Date,
  { personId }: { personId?: number } = {},
): Promise<void> {
  const persons = await db
    .select()
    .from(people)
    .where(personId === undefined ? undefined : eq(people.id, personId));
  if (persons.length === 0) return;
  const stored = await db
    .select({
      id: events.id,
      title: events.title,
      description: events.description,
      // The types read from the text, when the source could not tell them.
      types: sql<EventType[]>`coalesce(${events.readTypes}, ${events.types})`,
      startDate: events.startDate,
      endDate: events.endDate,
      minAge: events.minAge,
      names: events.names,
      city: events.city,
      region: events.region,
    })
    .from(events);

  for (const person of persons) {
    const criteria = personCriteria(person, now);
    const matches = stored.flatMap((event) => {
      const reasons = matchReasons(event, criteria);
      return reasons.length > 0 ? [{ eventId: event.id, reasons }] : [];
    });

    await db.transaction(async (tx) => {
      if (matches.length > 0) {
        await tx
          .insert(personEvents)
          .values(
            matches.map((match) => ({
              ...match,
              personId: person.id,
              firstSeenAt: now,
            })),
          )
          .onConflictDoUpdate({
            target: [personEvents.personId, personEvents.eventId],
            set: { reasons: sql`excluded.reasons` },
          });
      }
      await tx.delete(personEvents).where(
        and(
          eq(personEvents.personId, person.id),
          eq(personEvents.saved, false),
          matches.length > 0
            ? notInArray(
                personEvents.eventId,
                matches.map((match) => match.eventId),
              )
            : undefined,
        ),
      );
    });
  }
}
