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

  const rows = await db
    .insert(events)
    .values(
      items.map((item) => ({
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
        startDate: sql`excluded.start_date`,
        endDate: sql`excluded.end_date`,
        url: sql`excluded.url`,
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
 * no longer match the criteria, or that the source no longer lists. Returns how many.
 */
export async function deleteEventsNotIn(
  db: Db,
  source: string,
  keep: string[],
): Promise<number> {
  const deleted = await db
    .delete(events)
    .where(
      keep.length > 0
        ? and(eq(events.source, source), notInArray(events.externalId, keep))
        : eq(events.source, source),
    )
    .returning({ id: events.id });
  return deleted.length;
}
