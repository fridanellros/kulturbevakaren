import { sql } from "drizzle-orm";
import { inject } from "vitest";
import { createDb } from "@/lib/db/client";

/** A connection to the test database, emptied before each test in the file. */
export function setupTestDb() {
  const { db, pool } = createDb(inject("testDatabaseUrl"));

  beforeEach(async () => {
    await db.execute(
      sql`TRUNCATE events, fetch_runs, people, person_events, users, sessions, accounts, verifications, source_pages RESTART IDENTITY CASCADE`,
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  return db;
}
