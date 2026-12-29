import { connection } from "next/server";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { type FetchRunView, getLatestFetchRun } from "@/lib/jobs/fetch-runs";
import { Home } from "./home";

export default async function HomePage() {
  // Render per request, with the database as it is now (not at build time).
  await connection();
  return <Home lastRun={await readLastRun()} />;
}

/** The latest fetch run, or "unavailable" so the page still renders if the database is down. */
async function readLastRun(): Promise<FetchRunView | null | "unavailable"> {
  try {
    return await getLatestFetchRun(getDb(loadConfig().databaseUrl));
  } catch (error) {
    console.error("Could not read the latest fetch run:", error);
    return "unavailable";
  }
}
