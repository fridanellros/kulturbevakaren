import { and, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { people } from "@/lib/db/schema";
import type { Interest } from "@/lib/events/criteria";
import { EVENT_TYPES, type EventType } from "@/lib/events/types";
import type { LanguageModel } from "@/lib/llm/tasks";
import {
  type FreeTextReading,
  type Reading,
  readFreeText,
  readWithoutModel,
} from "./free-text";
import { type NewPerson, parseNewPerson } from "./people";

/** What the watch settings ("Bevakning") screen edits. */
export interface PersonSettings extends NewPerson {
  types: EventType[];
}

export type SettingsErrors = Partial<Record<keyof PersonSettings, string>>;

export type ParsedSettings =
  | { ok: true; settings: PersonSettings }
  | { ok: false; errors: SettingsErrors };

/**
 * Checks the settings form: the same fields as a new person, plus the types
 * (only known ones, each once, in the app's own order).
 */
export function parsePersonSettings(
  fields: {
    name?: unknown;
    gift?: unknown;
    giftDate?: unknown;
    freeText?: unknown;
    follows: unknown[];
    types: unknown[];
    birthYear?: unknown;
  },
  now: Date,
): ParsedSettings {
  const person = parseNewPerson(fields, now);
  const errors: SettingsErrors = person.ok ? {} : { ...person.errors };

  const types = EVENT_TYPES.filter((type) => fields.types.includes(type));

  if (!person.ok || Object.keys(errors).length > 0)
    return { ok: false, errors };
  return { ok: true, settings: { ...person.person, types } };
}

/** The settings, and how the saved free text was read. */
export type SavedSettings = PersonSettings & {
  id: number;
  /** The user themselves, who cannot be deleted. */
  isSelf: boolean;
  interests: Interest[];
  reading: Reading;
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
      types: people.types,
      interests: people.interests,
      reading: people.reading,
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
): Promise<boolean> {
  const saved = await getPersonSettings(db, userId, personId);
  if (!saved) return false;
  const keep =
    saved.freeText === settings.freeText &&
    (saved.reading.by !== "rules" || !model);
  const { interests, reading }: FreeTextReading = keep
    ? saved
    : await readFreeText(settings.freeText, model);
  const updated = await db
    .update(people)
    .set({
      ...settings,
      interests,
      reading,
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
