// Fetches, stores and ages events once, then exits.
// Run nightly by a systemd timer on the server (see deploy/README.md).
import { createDb } from "@/lib/db/client";
import { runFetchJob } from "@/lib/jobs/fetch-job";
import { fetchAllEvents } from "@/lib/sources/visit-stockholm/fetch";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const { db, pool } = createDb(databaseUrl);
const result = await runFetchJob(db, { fetchEvents: () => fetchAllEvents() });
await pool.end();

console.log(JSON.stringify(result));
if (result.status === "failed") process.exitCode = 1;
