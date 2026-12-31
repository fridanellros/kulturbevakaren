import { and, eq, lt, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import type { CulturalEvent } from "./types";

export interface UpsertResult {
  inserted: number;
  updated: number;
}

/**
 * Stores events in one statement: new ones are inserted, known ones
 * (same source and external id) are updated. `seenAt` is when they were fetched.
 * Each event may occur only once in `items`; Postgres refuses to update the
 * same row twice in one statement (fetchAllEvents already merges duplicates).
 */
export async function upsertEvents(
  db: Db,
  items: CulturalEvent[],
  seenAt: Date,
): Promise<UpsertResult> {
  if (items.length === 0) return { inserted: 0, updated: 0 };
  // Postgres refuses to update one row twice in a statement: a source may
  // give an event twice (a list that shifted between pages). The last wins.
  const unique = [
    ...new Map(
      items.map((item) => [`${item.source}\u0000${item.externalId}`, item]),
    ).values(),
  ];

  const rows = await db
    .insert(events)
    .values(
      // The venue's text is taken out: it is never stored.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      unique.map(({ sourceText, typesFromText, names, ...item }) => ({
        ...item,
        firstSeenAt: seenAt,
        lastSeenAt: seenAt,
      })),
    )
    .onConflictDoUpdate({
      target: [events.source, events.externalId],
      set: {
        title: sql`excluded.title`,
        description: sql`excluded.description`,
        venueName: sql`excluded.venue_name`,
        city: sql`excluded.city`,
        region: sql`excluded.region`,
        startDate: sql`excluded.start_date`,
        endDate: sql`excluded.end_date`,
        url: sql`excluded.url`,
        ticketUrl: sql`excluded.ticket_url`,
        types: sql`excluded.types`,
        performances: sql`excluded.performances`,
        lastSeenAt: sql`excluded.last_seen_at`,
      },
    })
    // A row that was just inserted, not updated, has xmax = 0 in Postgres.
    .returning({ inserted: sql<boolean>`(xmax = 0)` });

  const inserted = rows.filter((row) => row.inserted).length;
  return { inserted, updated: rows.length - inserted };
}

/** Deletes events whose last day is before `today` (YYYY-MM-DD). Returns how many. */
export async function deleteEndedEvents(
  db: Db,
  today: string,
): Promise<number> {
  const deleted = await db
    .delete(events)
    .where(lt(events.endDate, today))
    .returning({ id: events.id });
  return deleted.length;
}

/**
 * Deletes a source's events that are not in `keep` (external ids): ones that
 * no longer match the criteria, or that the source no longer lists. An event
 * someone has saved stays until it ends (deleteEndedEvents), as its match
 * does. Returns how many.
 */
export async function deleteEventsNotIn(
  db: Db,
  source: string,
  keep: string[],
): Promise<number> {
  // Named in full: inside the subquery a bare "id" could be read as another table's.
  const notSaved = sql`events.id NOT IN (SELECT person_events.event_id FROM person_events WHERE person_events.saved)`;
  const deleted = await db
    .delete(events)
    .where(
      keep.length > 0
        ? and(
            eq(events.source, source),
            notInArray(events.externalId, keep),
            notSaved,
          )
        : and(eq(events.source, source), notSaved),
    )
    .returning({ id: events.id });
  return deleted.length;
}
