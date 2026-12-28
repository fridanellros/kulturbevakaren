import { existsSync } from "node:fs";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import type { TestProject } from "vitest/node";
import { createDb } from "@/lib/db/client";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

/** Creates the test database if needed and brings it up to the latest migration. */
export default async function setup(project: TestProject) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set. See .env.example.");
  }

  const testUrl = new URL(databaseUrl);
  const testDatabase = `${testUrl.pathname.slice(1)}_test`;
  testUrl.pathname = `/${testDatabase}`;

  const admin = new Client({ connectionString: databaseUrl });
  await admin.connect();
  const { rowCount } = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [testDatabase],
  );
  if (rowCount === 0) {
    await admin.query(`CREATE DATABASE "${testDatabase}"`);
  }
  await admin.end();

  const { db, pool } = createDb(testUrl.href);
  await migrate(db, { migrationsFolder: "drizzle" });
  await pool.end();

  project.provide("testDatabaseUrl", testUrl.href);
}
