import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export function createDb(databaseUrl: string) {
  const pool = new Pool({
    connectionString: databaseUrl,
    // A fetch run holds one for its lock, and writes one-liners four at a
    // time: leave room for the pages and the health check.
    max: 10,
    connectionTimeoutMillis: 3_000,
  });
  const db = drizzle({ client: pool, schema, casing: "snake_case" });
  return { db, pool };
}

export type Db = ReturnType<typeof createDb>["db"];

let shared: { url: string; db: Db } | undefined;

/** The process's shared connection to the database at `url`. */
export function getDb(url: string): Db {
  if (shared?.url !== url) shared = { url, db: createDb(url).db };
  return shared.db;
}
