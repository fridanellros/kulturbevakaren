// Fetches, stores and ages events once, then exits.
// Run on Mondays and Thursdays by a systemd timer on the server (see deploy/README.md).
// Exits with code 1 if any source failed, so systemd shows the run as failed.
import { loadConfig } from "@/lib/config";
import { createDb } from "@/lib/db/client";
import { runFetchJob } from "@/lib/jobs/fetch-job";
import { claudeFromConfig } from "@/lib/llm/claude";
import { resolveSources } from "@/lib/sources/registry";

const config = loadConfig();
const { db, pool } = createDb(config.databaseUrl);
const result = await runFetchJob(db, {
  sources: resolveSources(config),
  model: claudeFromConfig(config.languageModel),
});
await pool.end();

console.log(JSON.stringify(result));
if (result.status === "partial" || result.status === "failed")
  process.exitCode = 1;
