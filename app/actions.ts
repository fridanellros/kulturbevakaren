"use server";

import { refresh } from "next/cache";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { runFetchJob } from "@/lib/jobs/fetch-job";
import { claudeFromConfig } from "@/lib/llm/claude";
import { resolveSources } from "@/lib/sources/registry";
import type { FetchOutcome } from "./fetch-panel";

/**
 * Runs the fetch job now, from the button on the home page.
 *
 * A Server Action can be called with a plain POST request, not only from our
 * button, so it checks sign-in itself. The job's lock lets only one run go at
 * a time.
 */
export async function fetchEventsNow(): Promise<FetchOutcome> {
  if (!(await getSignedInUser())) return { status: "unauthorized" };
  try {
    const config = loadConfig();
    const result = await runFetchJob(getDb(config.databaseUrl), {
      sources: resolveSources(config),
      model: claudeFromConfig(config.languageModel),
    });
    refresh();
    return { status: result.status };
  } catch (error) {
    console.error("The fetch from the button failed:", error);
    return { status: "error" };
  }
}
