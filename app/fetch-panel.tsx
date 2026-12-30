"use client";

import { useActionState } from "react";
import type { FetchRunStatus, FetchRunView } from "@/lib/jobs/fetch-runs";

export type FetchOutcome = {
  status:
    "succeeded" | "partial" | "failed" | "skipped" | "error" | "unauthorized";
};

const RUN_STATUS: Record<FetchRunStatus, string> = {
  running: "pågår",
  succeeded: "klar",
  partial: "delvis klar",
  failed: "misslyckades",
  interrupted: "avbruten",
};

const OUTCOME: Record<FetchOutcome["status"], string> = {
  succeeded: "Hämtningen är klar.",
  partial: "Hämtningen är klar, men alla källor svarade inte.",
  failed: "Hämtningen misslyckades.",
  skipped: "En hämtning pågår redan. Försök igen om en stund.",
  unauthorized: "Du behöver logga in igen.",
  error: "Något gick fel. Försök igen senare.",
};

interface Props {
  /** The latest run, null if there is none, "unavailable" if it could not be read. */
  lastRun: FetchRunView | null | "unavailable";
  /** Starts a fetch on the server (a Server Action). */
  fetchNow: () => Promise<FetchOutcome>;
}

/** The last fetch run and a button that starts a new one. */
export function FetchPanel({ lastRun, fetchNow }: Props) {
  const [outcome, formAction, pending] = useActionState<FetchOutcome | null>(
    () => fetchNow(),
    null,
  );
  const runGoing = typeof lastRun === "object" && lastRun?.status === "running";

  return (
    <section aria-labelledby="fetch-heading" className="fetch-panel">
      <h2 id="fetch-heading">Hämtning av evenemang</h2>
      <LastRun lastRun={lastRun} />
      <form action={formAction}>
        <button
          type="submit"
          className="button button-outline button-small"
          disabled={pending || runGoing}
        >
          {pending ? "Hämtar…" : "Hämta evenemang nu"}
        </button>
      </form>
      {outcome && <p role="status">{OUTCOME[outcome.status]}</p>}
    </section>
  );
}

function LastRun({ lastRun }: { lastRun: Props["lastRun"] }) {
  if (lastRun === "unavailable")
    return <p>Kunde inte läsa den senaste hämtningen.</p>;
  if (lastRun === null) return <p>Inga evenemang har hämtats än.</p>;

  return (
    <>
      <p>
        Senast: {lastRun.startedAtText}, {RUN_STATUS[lastRun.status]}
      </p>
      {lastRun.inserted !== null && (
        <p>
          {lastRun.inserted} nya, {lastRun.updated} uppdaterade,{" "}
          {lastRun.deleted} borttagna
        </p>
      )}
      {lastRun.sources.length > 0 && (
        <ul>
          {lastRun.sources.map((source) => (
            <li key={source.id}>
              {source.name}: {sourceText(source)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function sourceText(source: FetchRunView["sources"][number]): string {
  switch (source.status) {
    case "succeeded":
      return `${source.inserted} nya, ${source.updated} uppdaterade`;
    case "failed":
      return `misslyckades (${source.error})`;
    case "disabled":
      return `avstängd (${source.reason})`;
  }
}
