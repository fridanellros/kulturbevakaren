import { desc } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { fetchRuns } from "@/lib/db/schema";
import { SOURCES } from "@/lib/sources/registry";
import type { SourceRunResult } from "./fetch-job";

/** A run that is still "running" after this long was cut off (the row was never finished). */
const INTERRUPTED_AFTER_MS = 10 * 60 * 1000;

const stockholmTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  dateStyle: "medium",
  timeStyle: "short",
});

export type FetchRunStatus =
  "running" | "succeeded" | "partial" | "failed" | "interrupted";

/** The latest fetch run, ready to show. Plain values, so it can be passed to a client component. */
export interface FetchRunView {
  /** When the run started, in Stockholm time, e.g. "29 dec. 2026 04:00". */
  startedAtText: string;
  status: FetchRunStatus;
  inserted: number | null;
  updated: number | null;
  deleted: number | null;
  error: string | null;
  sources: Array<SourceRunResult & { name: string }>;
}

export async function getLatestFetchRun(
  db: Db,
  now: Date = new Date(),
): Promise<FetchRunView | null> {
  const [run] = await db
    .select()
    .from(fetchRuns)
    .orderBy(desc(fetchRuns.id))
    .limit(1);
  if (!run) return null;

  const interrupted =
    run.status === "running" &&
    now.getTime() - run.startedAt.getTime() > INTERRUPTED_AFTER_MS;

  return {
    startedAtText: stockholmTime.format(run.startedAt),
    status: interrupted ? "interrupted" : run.status,
    inserted: run.inserted,
    updated: run.updated,
    deleted: run.deleted,
    error: run.error,
    sources: (run.sources ?? []).map((source) => ({
      ...source,
      name: SOURCES.find((known) => known.id === source.id)?.name ?? source.id,
    })),
  };
}
