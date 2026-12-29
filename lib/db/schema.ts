import {
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { EventType } from "@/lib/events/types";
import type { SourceRunResult } from "@/lib/jobs/fetch-job";

/** Events from all sources. Column names become snake_case in the database. */
export const events = pgTable(
  "events",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    source: text().notNull(),
    externalId: text().notNull(),
    title: text().notNull(),
    description: text().notNull(),
    venueName: text(),
    city: text(),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }).notNull(),
    url: text(),
    types: text().array().notNull().$type<EventType[]>(),
    /** Start of each performance, ISO with offset; empty when only the range is known. */
    performances: text()
      .array()
      .notNull()
      .default(sql`'{}'`),
    /** When we first fetched the event. Used for "new events". */
    firstSeenAt: timestamp({ withTimezone: true }).notNull(),
    /** When a fetch last returned the event. */
    lastSeenAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    unique("events_source_external_id_unique").on(
      table.source,
      table.externalId,
    ),
    index().on(table.endDate),
  ],
);

/** One row per run of the fetch job (from the timer or the button). */
export const fetchRuns = pgTable("fetch_runs", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  startedAt: timestamp({ withTimezone: true }).notNull(),
  finishedAt: timestamp({ withTimezone: true }),
  status: text()
    .notNull()
    .$type<"running" | "succeeded" | "partial" | "failed">(),
  inserted: integer(),
  updated: integer(),
  deleted: integer(),
  error: text(),
  /** What happened with each source in the run. */
  sources: jsonb().$type<SourceRunResult[]>(),
});
