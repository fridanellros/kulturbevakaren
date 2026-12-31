"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import type { FetchRunStatus, FetchRunView } from "@/lib/jobs/fetch-runs";
import { GearIcon } from "./icons";

/** What the button's Server Action answers; the run itself goes on after. */
export type FetchOutcome = {
  status: "started" | "skipped" | "error" | "unauthorized";
};

const RUN_STATUS: Record<FetchRunStatus, string> = {
  running: "pågår",
  succeeded: "klar",
  partial: "delvis klar",
  failed: "misslyckades",
  interrupted: "avbruten",
};

const OUTCOME: Record<FetchOutcome["status"], string> = {
  started: "Hämtningen har startat.",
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

/** How often a page with a run going reads it again. */
const REFRESH_MS = 3000;

/** The last fetch run and a button that starts a new one. */
export function FetchPanel({ lastRun, fetchNow }: Props) {
  const [outcome, formAction, pending] = useActionState<FetchOutcome | null>(
    () => fetchNow(),
    null,
  );
  const runGoing = typeof lastRun === "object" && lastRun?.status === "running";
  // While a run goes, or one was just started, the page reads it again.
  const router = useRouter();
  const follow = runGoing || outcome?.status === "started";
  useEffect(() => {
    if (!follow) return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [follow, router]);

  return (
    <section aria-labelledby="fetch-heading" className="fetch-panel">
      <div className="fetch-panel-head">
        <h2 id="fetch-heading">Hämtning av evenemang</h2>
        <Link className="icon-button" href="/sources" aria-label="Välj källor">
          <GearIcon />
        </Link>
      </div>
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
  if (lastRun.status === "running") return <Progress run={lastRun} />;
  const failed = lastRun.sources.filter((source) => source.status === "failed");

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
      {failed.length > 0 && (
        <p>
          Misslyckades:{" "}
          {failed
            .map(
              (source) =>
                `${source.name} (${source.status === "failed" ? source.error : ""})`,
            )
            .join(", ")}
        </p>
      )}
      {lastRun.sources.length > 0 && (
        <details>
          <summary>Alla källor ({lastRun.sources.length})</summary>
          <ul>
            {lastRun.sources.map((source) => (
              <li key={source.id}>
                {source.name}: {sourceText(source)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** A run that is going: how many sources are read, as a bar. */
function Progress({ run }: { run: FetchRunView }) {
  const total = run.sources.filter((s) => s.status !== "disabled").length;
  const done = run.sources.filter(
    (s) => s.status === "succeeded" || s.status === "failed",
  ).length;
  return (
    <>
      <p>Startade {run.startedAtText}</p>
      <progress aria-label="Hämtning" value={done} max={total} />
      <p>
        {done < total
          ? `Hämtar … ${done} av ${total} källor`
          : "Alla källor lästa, skriver sammanfattningar …"}
      </p>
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
    case "waiting":
      return "inte läst";
  }
}
