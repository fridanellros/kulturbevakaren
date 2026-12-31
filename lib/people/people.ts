import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { people } from "@/lib/db/schema";
import { wantedTypes } from "@/lib/events/criteria";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { stockholmToday } from "@/lib/events/dates";
import { EVENT_TYPES, type EventType } from "@/lib/events/types";
import type { LanguageModel } from "@/lib/llm/tasks";
import { DEFAULT_REGION, isHomeRegion } from "@/lib/regions";
import { readAliases } from "./aliases";
import { readFreeText } from "./free-text";

/** What the "Ny person" form asks for. */
export interface NewPerson {
  name: string;
  /** ISO date, YYYY-MM-DD, or null when gift mode is off. */
  giftDate: string | null;
  freeText: string;
  /** Artists, groups or people, each once. */
  follows: string[];
  /** For age limits; null when not given. */
  birthYear: number | null;
  /** Also follows from outside the region (Sweden and the Nordics). */
  followsElsewhere: boolean;
  /** Where every kind of event is shown ("stockholm", "goteborg"). */
  region: string;
}

export type ParsedPerson =
  | { ok: true; person: NewPerson }
  | { ok: false; errors: Partial<Record<keyof NewPerson, string>> };

/** A person as the home page shows them. */
export interface PersonSummary {
  id: number;
  name: string;
  giftDate: string | null;
  freeText: string;
  follows: string[];
  /** The interests' labels. */
  interests: string[];
  types: EventType[];
  /** Matches that have not ended and came after the events were last viewed. */
  newEvents: number;
  /** The user themselves ("Du"). */
  isSelf: boolean;
}

const MAX_NAME = 60;
const MAX_FREE_TEXT = 2000;
const MAX_FOLLOW = 100;

/**
 * Checks the form's fields (strings from FormData; a checkbox is "on" when
 * ticked; follows trimmed, each once, whatever the case). The messages are
 * shown next to each field.
 */
export function parseNewPerson(
  fields: {
    name?: unknown;
    gift?: unknown;
    giftDate?: unknown;
    freeText?: unknown;
    follows?: unknown[];
    birthYear?: unknown;
    followsElsewhere?: unknown;
    region?: unknown;
  },
  now: Date,
): ParsedPerson {
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const name = text(fields.name);
  const freeText = text(fields.freeText);
  const gift = fields.gift === "on";
  const giftDate = gift ? text(fields.giftDate) : null;

  const errors: Partial<Record<keyof NewPerson, string>> = {};
  if (name === "") errors.name = "Skriv ett namn.";
  else if (name.length > MAX_NAME) errors.name = `Högst ${MAX_NAME} tecken.`;
  if (giftDate !== null) {
    if (!isIsoDate(giftDate)) errors.giftDate = "Välj ett datum.";
    else if (giftDate < stockholmToday(now))
      errors.giftDate = "Datumet har redan varit.";
  }
  if (freeText.length > MAX_FREE_TEXT)
    errors.freeText = `Högst ${MAX_FREE_TEXT} tecken.`;

  const year = text(fields.birthYear);
  const birthYear = year === "" ? null : Number(year);
  if (
    birthYear !== null &&
    !(
      /^\d{4}$/.test(year) &&
      birthYear >= 1900 &&
      birthYear <= Number(stockholmToday(now).slice(0, 4))
    )
  )
    errors.birthYear = "Skriv ett år, t.ex. 2016.";

  const region = text(fields.region) || DEFAULT_REGION;
  if (!isHomeRegion(region)) errors.region = "Välj ett område.";

  const follows: string[] = [];
  const seen = new Set<string>();
  for (const value of fields.follows ?? []) {
    const follow = text(value);
    const key = follow.toLocaleLowerCase("sv");
    if (follow === "" || seen.has(key)) continue;
    if (follow.length > MAX_FOLLOW)
      errors.follows = `Högst ${MAX_FOLLOW} tecken per namn.`;
    seen.add(key);
    follows.push(follow);
  }

  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : {
        ok: true,
        person: {
          name,
          giftDate,
          freeText,
          follows,
          birthYear,
          followsElsewhere: fields.followsElsewhere === "on",
          region,
        },
      };
}

/** A real calendar day written YYYY-MM-DD (so not 2027-02-30). */
function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
}

/**
 * Adds a person for the user, starting from the default profile. The free
 * text, read by the language model when there is one, replaces the default
 * interests; empty text keeps them. The types are the interests' types.
 */
export async function createPerson(
  db: Db,
  userId: string,
  person: NewPerson,
  now: Date,
  model: LanguageModel | null = null,
  { isSelf = false }: { isSelf?: boolean } = {},
): Promise<number> {
  const { interests, reading } = await readFreeText(person.freeText, model);
  const followAliases = await readAliases(person.follows, {}, model);
  const [row] = await db
    .insert(people)
    .values({
      userId,
      ...person,
      interests,
      reading,
      followAliases,
      // With no interests yet, every type: those written later are not turned off.
      types:
        interests.length > 0
          ? wantedTypes({ follows: person.follows, interests, from: "" })
          : [...EVENT_TYPES],
      createdAt: now,
      updatedAt: now,
      isSelf,
    })
    .returning({ id: people.id });
  if (!row) throw new Error("Adding the person returned no row");
  return row.id;
}

/**
 * Creates the user's own person ("Du") with the template's follows, named by their
 * first name, unless they have one. Returns the new person's id, or null
 * when there was one already.
 */
export async function ensureSelf(
  db: Db,
  user: { id: string; name: string },
  now: Date,
  model: LanguageModel | null = null,
): Promise<number | null> {
  const [own] = await db
    .select({ id: people.id })
    .from(people)
    .where(and(eq(people.userId, user.id), eq(people.isSelf, true)));
  if (own) return null;
  const name = user.name.trim().split(/\s+/)[0] || "Jag";
  try {
    return await createPerson(
      db,
      user.id,
      // The template's follows, but not its interests: barnteater would
      // read the user as a child.
      {
        name,
        giftDate: null,
        follows: PERSON_TEMPLATE.follows,
        freeText: "",
        birthYear: null,
        followsElsewhere: false,
        region: DEFAULT_REGION,
      },
      now,
      model,
      { isSelf: true },
    );
  } catch (error) {
    // Two requests at once: the unique index lets only one person through.
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

/** Postgres's "unique_violation", on the error itself or on what it wraps (Drizzle wraps pg's). */
function isUniqueViolation(error: unknown): boolean {
  const code = (value: unknown) =>
    value !== null && typeof value === "object" && "code" in value
      ? value.code
      : undefined;
  const cause = error instanceof Error ? error.cause : undefined;
  return code(error) === "23505" || code(cause) === "23505";
}

/** The user's people: themselves first, then oldest first. Never anyone else's. */
export async function listPeople(
  db: Db,
  userId: string,
  now: Date = new Date(),
): Promise<PersonSummary[]> {
  // Columns are named in full: inside the subquery a bare "id" would be events.id.
  const newEvents = sql<number>`(
    SELECT count(*)::int FROM person_events
    JOIN events ON events.id = person_events.event_id
    WHERE person_events.person_id = people.id
      AND events.end_date >= ${stockholmToday(now)}
      AND person_events.first_seen_at > coalesce(people.events_viewed_at, '-infinity')
      -- Matches are kept for every source; an account's switched-off
      -- sources are only left out of what it is shown.
      AND events.source NOT IN (
        SELECT source_id FROM switched_off_sources
        WHERE switched_off_sources.user_id = people.user_id
      )
  )`;
  const rows = await db
    .select({ person: people, newEvents })
    .from(people)
    .where(eq(people.userId, userId))
    .orderBy(desc(people.isSelf), asc(people.createdAt), asc(people.id));
  return rows.map(({ person, newEvents }) => ({
    id: person.id,
    name: person.name,
    giftDate: person.giftDate,
    freeText: person.freeText,
    follows: person.follows,
    interests: person.interests.map((interest) => interest.label),
    types: person.types,
    newEvents,
    isSelf: person.isSelf,
  }));
}
