import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { fetchRuns } from "@/lib/db/schema";
import {
  defaultProfile,
  matchesCriteria,
  type SearchCriteria,
} from "@/lib/events/criteria";
import { stockholmToday } from "@/lib/events/dates";
import {
  deleteEndedEvents,
  deleteEventsNotIn,
  upsertEvents,
} from "@/lib/events/store";
import type { ResolvedSource } from "@/lib/sources/registry";

/** Any fixed number; Postgres advisory locks are named by numbers. */
const FETCH_JOB_LOCK = 8_420_001;

export type SourceRunResult =
  | { id: string; status: "succeeded"; inserted: number; updated: number }
  | { id: string; status: "failed"; error: string }
  | { id: string; status: "disabled"; reason: string };

export type FetchJobResult =
  | {
      /** succeeded: every enabled source worked. partial: some failed. failed: none worked. */
      status: "succeeded" | "partial" | "failed";
      inserted: number;
      updated: number;
      deleted: number;
      sources: SourceRunResult[];
    }
  | { status: "skipped" };

export interface FetchJobOptions {
  sources: ResolvedSource[];
  /** What to gather. Until people exist: the default profile. */
  criteria?: SearchCriteria;
  now?: () => Date;
}

/**
 * Fetches events for the criteria from each enabled source, stores those that
 * match and removes the source's events that no longer do, deletes ended events,
 * and records the run in fetch_runs. A source that fails does not stop the
 * others. Only one run at a time, across containers: a run that starts while
 * another is going is skipped.
 */
export async function runFetchJob(
  db: Db,
  { sources, criteria, now = () => new Date() }: FetchJobOptions,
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
      return await run(db, sources, criteria ?? defaultProfile(now()), now);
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
  sources: ResolvedSource[],
  criteria: SearchCriteria,
  now: () => Date,
): Promise<FetchJobResult> {
  const [created] = await db
    .insert(fetchRuns)
    .values({ startedAt: now(), status: "running" })
    .returning({ id: fetchRuns.id });
  if (!created) throw new Error("Could not record the fetch run");

  const results: SourceRunResult[] = [];
  let unmatched = 0;
  for (const source of sources) {
    if (source.status === "disabled") {
      results.push({
        id: source.id,
        status: "disabled",
        reason: source.reason,
      });
      continue;
    }
    try {
      const fetched = await source.fetchEvents(criteria);
      const matches = fetched.filter((event) =>
        matchesCriteria(event, criteria),
      );
      const { inserted, updated } = await upsertEvents(db, matches, now());
      // Only after a successful fetch: a source that is down keeps its events.
      unmatched += await deleteEventsNotIn(
        db,
        source.id,
        matches.map((event) => event.externalId),
      );
      results.push({ id: source.id, status: "succeeded", inserted, updated });
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : String(cause);
      results.push({ id: source.id, status: "failed", error });
    }
  }

  // Ageing only depends on the date, so it runs even if sources failed.
  const deleted =
    unmatched + (await deleteEndedEvents(db, stockholmToday(now())));

  const succeeded = results.filter((result) => result.status === "succeeded");
  const failed = results.filter((result) => result.status === "failed");
  const status =
    succeeded.length === 0
      ? "failed"
      : failed.length > 0
        ? "partial"
        : "succeeded";
  const errors =
    succeeded.length === 0 && failed.length === 0
      ? ["No source is enabled"]
      : failed.map((result) => result.error);
  const inserted = succeeded.reduce((sum, result) => sum + result.inserted, 0);
  const updated = succeeded.reduce((sum, result) => sum + result.updated, 0);

  await db
    .update(fetchRuns)
    .set({
      status,
      finishedAt: now(),
      inserted,
      updated,
      deleted,
      error: errors.length > 0 ? errors.join("; ") : null,
      sources: results,
    })
    .where(eq(fetchRuns.id, created.id));
  return { status, inserted, updated, deleted, sources: results };
}
