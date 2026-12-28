import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { fetchRuns } from "@/lib/db/schema";
import { stockholmToday } from "@/lib/events/dates";
import { deleteEndedEvents, upsertEvents } from "@/lib/events/store";
import type { CulturalEvent } from "@/lib/events/types";

/** Any fixed number; Postgres advisory locks are named by numbers. */
const FETCH_JOB_LOCK = 8_420_001;

export type FetchJobResult =
  | { status: "succeeded"; inserted: number; updated: number; deleted: number }
  | { status: "failed"; error: string }
  | { status: "skipped" };

export interface FetchJobOptions {
  fetchEvents: () => Promise<CulturalEvent[]>;
  now?: () => Date;
}

/**
 * Fetches, stores and ages events, and records the run in fetch_runs.
 * Only one run at a time, across containers: a run that starts while another
 * is going is skipped. Nothing is deleted if the fetch fails.
 */
export async function runFetchJob(
  db: Db,
  { fetchEvents, now = () => new Date() }: FetchJobOptions,
): Promise<FetchJobResult> {
  // An advisory lock belongs to one connection, so hold one for the whole run.
  const lockConnection = await db.$client.connect();
  try {
    const { rows } = await lockConnection.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [FETCH_JOB_LOCK],
    );
    if (!rows[0]?.locked) return { status: "skipped" };

    try {
      return await run(db, fetchEvents, now);
    } finally {
      await lockConnection.query("SELECT pg_advisory_unlock($1)", [
        FETCH_JOB_LOCK,
      ]);
    }
  } finally {
    lockConnection.release();
  }
}

async function run(
  db: Db,
  fetchEvents: () => Promise<CulturalEvent[]>,
  now: () => Date,
): Promise<FetchJobResult> {
  const [created] = await db
    .insert(fetchRuns)
    .values({ startedAt: now(), status: "running" })
    .returning({ id: fetchRuns.id });
  if (!created) throw new Error("Could not record the fetch run");
  const { id } = created;

  try {
    const fetched = await fetchEvents();
    const seenAt = now();
    const { inserted, updated } = await upsertEvents(db, fetched, seenAt);
    const deleted = await deleteEndedEvents(db, stockholmToday(seenAt));

    await db
      .update(fetchRuns)
      .set({
        status: "succeeded",
        finishedAt: now(),
        inserted,
        updated,
        deleted,
      })
      .where(eq(fetchRuns.id, id));
    return { status: "succeeded", inserted, updated, deleted };
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    await db
      .update(fetchRuns)
      .set({ status: "failed", finishedAt: now(), error })
      .where(eq(fetchRuns.id, id));
    return { status: "failed", error };
  }
}
