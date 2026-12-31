import { desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { fetchRuns } from "@/lib/db/schema";
import {
  criteriaFingerprint,
  matchesCriteria,
  type SearchCriteria,
} from "@/lib/events/criteria";
import { stockholmToday } from "@/lib/events/dates";
import {
  deleteEndedEvents,
  deleteEventsNotIn,
  upsertEvents,
} from "@/lib/events/store";
import { type OneLinerResult, writeOneLiners } from "@/lib/events/one-liners";
import { sourcesNobodyWants } from "@/lib/sources/account-sources";
import { dbPageCache } from "@/lib/sources/page-cache";
import type { CulturalEvent } from "@/lib/events/types";
import type { LanguageModel } from "@/lib/llm/tasks";
import { criteriaForEveryone, updateMatches } from "@/lib/people/matches";
import type { ResolvedSource } from "@/lib/sources/registry";

/** Any fixed number; Postgres advisory locks are named by numbers. */
const FETCH_JOB_LOCK = 8_420_001;

/** Only after this long since the last full read is a source read in full again. */
const FULL_READ_AFTER_MS = 6 * 24 * 60 * 60 * 1000;

/** How many earlier runs to look through for a source's last read. */
const RUNS_TO_CHECK = 50;

export type SourceRunResult =
  | {
      id: string;
      status: "succeeded";
      inserted: number;
      updated: number;
      /**
       * full: everything was read. new: only what changed since the last read.
       * Missing in runs from before reading only what is new.
       */
      mode?: "full" | "new";
      /** The search that was read; see criteriaFingerprint. Missing in older runs. */
      fingerprint?: string;
    }
  | { id: string; status: "failed"; error: string }
  | { id: string; status: "disabled"; reason: string }
  /** Not read yet: the run records every source at its start, for progress. */
  | { id: string; status: "waiting" };

export type FetchJobResult =
  | {
      /** succeeded: every enabled source worked. partial: some failed. failed: none worked. */
      status: "succeeded" | "partial" | "failed";
      inserted: number;
      updated: number;
      deleted: number;
      sources: SourceRunResult[];
      /** Only when there is a language model. */
      oneLiners?: OneLinerResult;
    }
  | { status: "skipped" };

export interface FetchJobOptions {
  sources: ResolvedSource[];
  /** What to gather. Normally left out: what all people want (see criteriaForEveryone). */
  criteria?: SearchCriteria;
  /** Writes a one-liner for each new matched event; none without it. */
  model?: LanguageModel | null;
  now?: () => Date;
  /** How many sources are read at a time; each site still gets one request at a time. */
  parallel?: number;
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
  {
    sources,
    criteria,
    model = null,
    now = () => new Date(),
    parallel = 4,
  }: FetchJobOptions,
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
      return await run(
        db,
        sources,
        criteria ?? (await criteriaForEveryone(db, now())),
        model,
        now,
        parallel,
      );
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
  model: LanguageModel | null,
  now: () => Date,
  parallel: number,
): Promise<FetchJobResult> {
  // Every source is in the run from the start, waiting, and each is
  // recorded as it finishes: the home page shows the run's progress.
  const nobodyWants = await sourcesNobodyWants(db);
  sources = sources.map((source) =>
    source.status === "enabled" && nobodyWants.includes(source.id)
      ? {
          id: source.id,
          name: source.name,
          status: "disabled",
          reason: "switched off by every account",
        }
      : source,
  );
  const results: SourceRunResult[] = sources.map((source) =>
    source.status === "disabled"
      ? { id: source.id, status: "disabled", reason: source.reason }
      : { id: source.id, status: "waiting" },
  );
  const [created] = await db
    .insert(fetchRuns)
    .values({ startedAt: now(), status: "running", sources: results })
    .returning({ id: fetchRuns.id });
  if (!created) throw new Error("Could not record the fetch run");
  // One write at a time, each with everything so far, so the record
  // never goes back when sources finish together.
  let writing = Promise.resolve();
  const record = (index: number, result: SourceRunResult) => {
    results[index] = result;
    const snapshot = [...results];
    writing = writing.then(async () => {
      await db
        .update(fetchRuns)
        .set({ sources: snapshot })
        .where(eq(fetchRuns.id, created.id));
    });
    return writing;
  };

  const fingerprint = criteriaFingerprint(criteria);
  const earlier = await earlierRuns(db);
  const matched: CulturalEvent[] = [];
  let unmatched = 0;
  const readOne = async (source: ResolvedSource, index: number) => {
    if (source.status === "disabled") return;
    try {
      const since = source.readsChangesSince
        ? readSince(source.id, fingerprint, earlier, now())
        : null;
      const mode = since ? "new" : "full";
      const fetched = await source.fetchEvents(criteria, since, {
        pages: dbPageCache(db, source.id, now()),
      });
      const matches = fetched
        .map((event) =>
          event.region == null && source.region
            ? { ...event, region: source.region }
            : event,
        )
        .filter((event) => matchesCriteria(event, criteria));
      const { inserted, updated } = await upsertEvents(db, matches, now());
      matched.push(...matches);
      // Only after a successful full read: a source that is down keeps its
      // events, and a read of what is new cannot tell what has gone.
      if (mode === "full") {
        // Awaited first: `unmatched += await …` reads the count before the
        // wait, and sources read in parallel would lose each other's.
        const removed = await deleteEventsNotIn(
          db,
          source.id,
          matches.map((event) => event.externalId),
        );
        unmatched += removed;
      }
      await record(index, {
        id: source.id,
        status: "succeeded",
        inserted,
        updated,
        mode,
        fingerprint,
      });
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : String(cause);
      await record(index, { id: source.id, status: "failed", error });
    }
  };
  await inParallel(sources, parallel, readOne);

  // Ageing only depends on the date, so it runs even if sources failed.
  const deleted =
    unmatched + (await deleteEndedEvents(db, stockholmToday(now())));
  // After the deletions, so only events that are still stored are asked for,
  // and before matching, which uses the age limits read with them.
  const oneLiners = model
    ? await writeOneLiners(db, model, matched)
    : undefined;
  await updateMatches(db, now());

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
  return {
    status,
    inserted,
    updated,
    deleted,
    sources: results,
    ...(oneLiners && { oneLiners }),
  };
}

type EarlierRun = { startedAt: Date; sources: SourceRunResult[] | null };

/** The latest finished runs that read something, newest first. */
function earlierRuns(db: Db): Promise<EarlierRun[]> {
  return db
    .select({ startedAt: fetchRuns.startedAt, sources: fetchRuns.sources })
    .from(fetchRuns)
    .where(inArray(fetchRuns.status, ["succeeded", "partial"]))
    .orderBy(desc(fetchRuns.id))
    .limit(RUNS_TO_CHECK);
}

/**
 * When a source may read only what is new: since the start of its last
 * successful run with the same search, as long as it was read in full with
 * that search less than six days ago. Otherwise null, a full read.
 */
function readSince(
  sourceId: string,
  fingerprint: string,
  earlier: EarlierRun[],
  now: Date,
): Date | null {
  const reads = earlier.flatMap((run) =>
    (run.sources ?? [])
      .filter(
        (result): result is Extract<SourceRunResult, { status: "succeeded" }> =>
          result.id === sourceId &&
          result.status === "succeeded" &&
          result.fingerprint === fingerprint,
      )
      .map((result) => ({ startedAt: run.startedAt, mode: result.mode })),
  );
  const lastFull = reads.find((read) => read.mode === "full");
  if (!lastFull) return null;
  if (now.getTime() - lastFull.startedAt.getTime() >= FULL_READ_AFTER_MS) {
    return null;
  }
  return reads[0]?.startedAt ?? null;
}

/** Calls `work` on every item, at most `limit` at a time. */
async function inParallel<T>(
  items: T[],
  limit: number,
  work: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      await work(items[index] as T, index);
    }
  };
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker),
  );
}
