import { and, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { people } from "@/lib/db/schema";
import type { Interest } from "@/lib/events/criteria";
import type { LanguageModel } from "@/lib/llm/tasks";
import {
  type FreeTextReading,
  type Reading,
  readFreeText,
  readWithoutModel,
} from "./free-text";
import { type Aliases, keptAliases, readAliases } from "./aliases";
import { type NewPerson, parseNewPerson } from "./people";

/** What the watch settings ("Bevakning") screen edits. */
export type PersonSettings = NewPerson;

export type SettingsErrors = Partial<Record<keyof PersonSettings, string>>;

export type ParsedSettings =
  | { ok: true; settings: PersonSettings }
  | { ok: false; errors: SettingsErrors };

/**
 * Checks the settings form: the same fields as a new person. Types are not
 * set by hand: the free text says what the person wants and does not.
 */
export function parsePersonSettings(
  fields: {
    name?: unknown;
    gift?: unknown;
    giftDate?: unknown;
    freeText?: unknown;
    follows: unknown[];
    birthYear?: unknown;
    followsElsewhere?: unknown;
    region?: unknown;
  },
  now: Date,
): ParsedSettings {
  const person = parseNewPerson(fields, now);
  const errors: SettingsErrors = person.ok ? {} : { ...person.errors };

  if (!person.ok || Object.keys(errors).length > 0)
    return { ok: false, errors };
  return { ok: true, settings: person.person };
}

/** The settings, and how the saved free text was read. */
export type SavedSettings = PersonSettings & {
  id: number;
  /** The user themselves, who cannot be deleted. */
  isSelf: boolean;
  interests: Interest[];
  reading: Reading;
  /** Other spellings of each follow ("Jocke Berg" for "Joakim Berg"). */
  followAliases: Aliases;
};

/** The person's settings, or null when they are not the user's. */
export async function getPersonSettings(
  db: Db,
  userId: string,
  personId: number,
): Promise<SavedSettings | null> {
  const [row] = await db
    .select({
      id: people.id,
      name: people.name,
      giftDate: people.giftDate,
      freeText: people.freeText,
      follows: people.follows,
      birthYear: people.birthYear,
      followsElsewhere: people.followsElsewhere,
      region: people.region,
      interests: people.interests,
      reading: people.reading,
      followAliases: people.followAliases,
      isSelf: people.isSelf,
    })
    .from(people)
    .where(and(eq(people.id, personId), eq(people.userId, userId)));
  if (!row) return null;
  // People saved before step 14 were read without the model.
  return {
    ...row,
    reading: row.reading ?? readWithoutModel(row.freeText).reading,
  };
}

/**
 * Saves the settings of the user's own person. The free text is read again
 * (by the language model when there is one) when it has changed, or when it
 * was last read without the model; otherwise its reading is kept. False when
 * the person is not the user's.
 */
export async function updatePersonSettings(
  db: Db,
  userId: string,
  personId: number,
  settings: PersonSettings,
  now: Date,
  model: LanguageModel | null = null,
  /** The spellings the form still sends, as JSON: removing one is allowed. */
  { aliases }: { aliases?: string } = {},
): Promise<boolean> {
  const saved = await getPersonSettings(db, userId, personId);
  if (!saved) return false;
  const keep =
    saved.freeText === settings.freeText &&
    (saved.reading.by !== "rules" || !model);
  const { interests, reading }: FreeTextReading = keep
    ? saved
    : await readFreeText(settings.freeText, model);
  const followAliases = await readAliases(
    settings.follows,
    keptAliases(saved.followAliases, aliases),
    model,
  );
  const updated = await db
    .update(people)
    .set({
      ...settings,
      interests,
      reading,
      followAliases,
      updatedAt: now,
    })
    .where(and(eq(people.id, personId), eq(people.userId, userId)))
    .returning({ id: people.id });
  return updated.length > 0;
}

/** Deletes the user's own person; their matches go with them. False if not the user's. */
export async function deletePerson(
  db: Db,
  userId: string,
  personId: number,
): Promise<boolean> {
  const deleted = await db
    .delete(people)
    // The user's own person would only be created again: never deleted.
    .where(
      and(
        eq(people.id, personId),
        eq(people.userId, userId),
        eq(people.isSelf, false),
      ),
    )
    .returning({ id: people.id });
  return deleted.length > 0;
}
