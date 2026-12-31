import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { Interest, MatchReason } from "@/lib/events/criteria";
import type { EventType } from "@/lib/events/types";
import type { SourceRunResult } from "@/lib/jobs/fetch-job";
import type { Reading } from "@/lib/people/free-text";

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
    /** Where tickets are sold, when known: a ticket shop's link. */
    ticketUrl: text(),
    types: text().array().notNull().$type<EventType[]>(),
    /**
     * The types the language model read from the venue's text, for a source
     * that cannot tell them; matching prefers them. Never set by a fetch.
     */
    readTypes: text().array().$type<EventType[]>(),
    /**
     * Names in the venue's text (performers, composers), read by the language
     * model with the one-liner; follows match them too. Facts, not the text.
     */
    names: text().array(),
    /** Start of each performance, ISO with offset; empty when only the range is known. */
    performances: text()
      .array()
      .notNull()
      .default(sql`'{}'`),
    /** When we first fetched the event. Used for "new events". */
    firstSeenAt: timestamp({ withTimezone: true }).notNull(),
    /** When a fetch last returned the event. */
    lastSeenAt: timestamp({ withTimezone: true }).notNull(),
    /**
     * One sentence in our own words, written by the language model from the
     * venue's text (step 14). Null until written, or when the text said too little.
     */
    oneLiner: text(),
    /** A hash of the text the one-liner was written from (never the text itself). */
    oneLinerOf: text(),
    /** The lowest age allowed in, read from the venue's text with the one-liner. */
    minAge: integer(),
    /**
     * Where the event is ("stockholm", "sverige", "norden"): a local source's
     * region, or what a national source says. Null when not known.
     */
    region: text(),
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

// Sign-in (Better Auth). The fields are Better Auth's own; a test compares
// them with what the installed version expects. Ids are Better Auth's strings.

const created = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/** Everyone who has signed in. */
export const users = pgTable("users", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: created(),
  updatedAt: updated(),
});

/** Who is signed in where: one row per session cookie. */
export const sessions = pgTable(
  "sessions",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt: created(),
    updatedAt: updated(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index().on(table.userId)],
);

/** The Google account behind each user. */
export const accounts = pgTable(
  "accounts",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (table) => [index().on(table.userId)],
);

/**
 * The events that match a person, updated after every fetch. A saved match
 * stays until its event is removed, even if the person no longer matches it.
 */
export const personEvents = pgTable(
  "person_events",
  {
    personId: integer()
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    eventId: integer()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Why it matches, shown with the event. */
    reasons: jsonb().$type<MatchReason[]>().notNull(),
    /** When it first matched this person. */
    firstSeenAt: timestamp({ withTimezone: true }).notNull(),
    /** The star ("Sparade"). */
    saved: boolean().notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.eventId] }),
    index().on(table.eventId),
  ],
);

/** Short-lived values during sign-in, such as the OAuth state. */
export const verifications = pgTable(
  "verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (table) => [index().on(table.identifier)],
);

/** The tables by Better Auth's model names, for its Drizzle adapter. */
export const authSchema = {
  user: users,
  session: sessions,
  account: accounts,
  verification: verifications,
};

/**
 * Someone a user watches events for ("Person" in the mockup). Only that user
 * sees them. Follows, interests and types start from the default profile.
 */
export const people = pgTable(
  "people",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** Gift mode ("Presentläge"): only events after this day. Null when off. */
    giftDate: date({ mode: "string" }),
    /** "Vad tycker personen om?" Stored and shown; interpreted from step 14. */
    freeText: text().notNull().default(""),
    follows: text().array().notNull(),
    /**
     * Other spellings of each follow, read by the language model when the
     * person is saved ("Joakim Berg": ["Jocke Berg"]); a person can remove one.
     */
    /** Suggestions the person turned down, so they are not offered again. */
    dismissedSuggestions: text().array().notNull().default([]),
    followAliases: jsonb()
      .$type<Record<string, string[]>>()
      .notNull()
      .default({}),
    interests: jsonb().$type<Interest[]>().notNull(),
    /** How the free text was read (step 14); null for people saved before. */
    reading: jsonb().$type<Reading>(),
    /** Limits the interest matches; follows match whatever the type. */
    types: text().array().notNull().$type<EventType[]>(),
    createdAt: created(),
    updatedAt: updated(),
    /** When the user last opened the person's events; newer matches are "new". */
    eventsViewedAt: timestamp({ withTimezone: true }),
    /**
     * Matches first seen after this were new at the latest visit that brought
     * news: the "Nya" tab. Null before the first such visit (everything is new).
     */
    newSince: timestamp({ withTimezone: true }),
    /** For age limits: compared with an event's minimum age in its year. */
    birthYear: integer(),
    /** The region whose events the person wants ("stockholm"). */
    region: text().notNull().default("stockholm"),
    /** Also follows from outside the region (Sweden and the Nordics). */
    followsElsewhere: boolean().notNull().default(false),
    /** The user themselves ("Du"): created for every user, at most one each. */
    isSelf: boolean().notNull().default(false),
  },
  (table) => [
    index().on(table.userId),
    uniqueIndex("people_one_self_per_user")
      .on(table.userId)
      .where(sql`${table.isSelf}`),
  ],
);

/**
 * What a source read from each page of a site without an API, so a large
 * site is read a few pages a run, and a page only again when it has changed
 * (its `lastmod` in the sitemap). Only facts: never the venue's text.
 */
export const sourcePages = pgTable(
  "source_pages",
  {
    source: text().notNull(),
    url: text().notNull(),
    /** The page's last change, as the site gives it. */
    lastmod: text().notNull(),
    /** What was read from the page; null when it had nothing to read. */
    facts: jsonb(),
    readAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.url] })],
);

/**
 * The sources an account has switched off ("Källor", behind the gear on the
 * fetch panel). Every source is on until switched off. A source is read when
 * any account has it on; a person sees the matches of their account's sources.
 */
export const switchedOffSources = pgTable(
  "switched_off_sources",
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sourceId: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.sourceId] })],
);
