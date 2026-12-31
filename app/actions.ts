"use server";

import { after } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { runFetchJob } from "@/lib/jobs/fetch-job";
import { getLatestFetchRun } from "@/lib/jobs/fetch-runs";
import { claudeFromConfig } from "@/lib/llm/claude";
import { resolveSources } from "@/lib/sources/registry";
import type { FetchOutcome } from "./fetch-panel";

/**
 * Starts the fetch job from the button on the home page, and answers at
 * once: a run takes minutes, longer than a proxy waits for an answer (nginx:
 * 60 s), so it runs after the response. The page shows how it went when it
 * is read again.
 *
 * A Server Action can be called with a plain POST request, not only from our
 * button, so it checks sign-in itself. The job's lock lets only one run go at
 * a time; a run already going is told at once.
 */
export async function fetchEventsNow(): Promise<FetchOutcome> {
  if (!(await getSignedInUser())) return { status: "unauthorized" };
  try {
    const config = loadConfig();
    const db = getDb(config.databaseUrl);
    if ((await getLatestFetchRun(db))?.status === "running") {
      return { status: "skipped" };
    }
    after(async () => {
      try {
        await runFetchJob(db, {
          sources: resolveSources(config),
          model: claudeFromConfig(config.languageModel),
        });
      } catch (error) {
        console.error("The fetch from the button failed:", error);
      }
    });
    return { status: "started" };
  } catch (error) {
    console.error("The fetch from the button failed:", error);
    return { status: "error" };
  }
}
