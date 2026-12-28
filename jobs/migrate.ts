// Checks the configuration and brings the database up to the latest migration.
// Runs when the app container starts, before the web server: if a required
// setting is missing, the container stops here with an error that names it.
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { loadConfig } from "@/lib/config";
import { createDb } from "@/lib/db/client";

const config = loadConfig();
const { db, pool } = createDb(config.databaseUrl);
await migrate(db, { migrationsFolder: "drizzle" });
await pool.end();
console.log("Database migrated");
