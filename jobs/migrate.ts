// Brings the database up to the latest migration in drizzle/.
// Runs when the app container starts, before the web server.
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb } from "@/lib/db/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const { db, pool } = createDb(databaseUrl);
await migrate(db, { migrationsFolder: "drizzle" });
await pool.end();
console.log("Database migrated");
