"use server";

import { refresh } from "next/cache";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { runFetchJob } from "@/lib/jobs/fetch-job";
import { resolveSources } from "@/lib/sources/registry";
import type { FetchOutcome } from "./fetch-panel";

/**
 * Runs the fetch job now, from the button on the home page.
 *
 * A Server Action can be called with a plain POST request, not only from our
 * button. Until sign-in exists (roadmap step 11) the protection is that the app
 * is only reachable from the home network, and that the job's lock lets only one
 * run go at a time. Step 11 adds a sign-in check here.
 */
export async function fetchEventsNow(): Promise<FetchOutcome> {
  try {
    const config = loadConfig();
    const result = await runFetchJob(getDb(config.databaseUrl), {
      sources: resolveSources(config),
    });
    refresh();
    return { status: result.status };
  } catch (error) {
    console.error("The fetch from the button failed:", error);
    return { status: "error" };
  }
}
