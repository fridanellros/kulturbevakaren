"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { runFetchJob } from "@/lib/jobs/fetch-job";
import { claudeFromConfig } from "@/lib/llm/claude";
import { updateMatches } from "@/lib/people/matches";
import {
  deletePerson,
  parsePersonSettings,
  type SettingsErrors,
  updatePersonSettings,
} from "@/lib/people/settings";
import { resolveSources } from "@/lib/sources/registry";
import {
  dismissSuggestion,
  type Suggestion,
  suggestFor,
} from "@/lib/people/suggestions";

/** What the form shows after a submit that saved nothing. */
export interface SettingsState {
  status?: "unauthorized" | "notFound";
  errors?: SettingsErrors;
  /** What was sent, so the form keeps it. */
  values?: {
    name?: string;
    gift?: string;
    giftDate?: string;
    freeText?: string;
    birthYear?: string;
    followsElsewhere?: string;
    region?: string;
    follows: string[];
  };
}

/**
 * Saves the watch settings ("Bevakning") of the user's own person (a changed
 * free text read by the language model when it is on), updates
 * their matches among the stored events at once, and goes to their events.
 * Then, after the response, fetches from the sources for the new search; a
 * run that is already going makes it skip, and the timed runs catch up.
 */
export async function savePersonSettingsAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await getSignedInUser();
  if (!user) return { status: "unauthorized" };
  const personId = Number(formData.get("personId"));
  if (!Number.isInteger(personId)) return { status: "notFound" };

  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : undefined;
  };
  const all = (key: string) =>
    formData.getAll(key).filter((value) => typeof value === "string");
  const values: NonNullable<SettingsState["values"]> = {
    follows: all("follows"),
  };
  for (const key of [
    "name",
    "gift",
    "giftDate",
    "freeText",
    "birthYear",
    "followsElsewhere",
    "region",
  ] as const) {
    const value = text(key);
    if (value !== undefined) values[key] = value;
  }

  const now = new Date();
  const parsed = parsePersonSettings(values, now);
  if (!parsed.ok) return { errors: parsed.errors, values };

  const config = loadConfig();
  const db = getDb(config.databaseUrl);
  if (
    !(await updatePersonSettings(
      db,
      user.id,
      personId,
      parsed.settings,
      now,
      claudeFromConfig(config.languageModel),
      { aliases: text("aliases") },
    ))
  )
    return { status: "notFound" };
  await updateMatches(db, now, { personId });

  after(async () => {
    try {
      await runFetchJob(db, {
        sources: resolveSources(config),
        model: claudeFromConfig(config.languageModel),
      });
    } catch (error) {
      console.error("The fetch after saving settings failed:", error);
    }
  });
  redirect(`/people/${personId}`);
}

/**
 * Deletes the user's own person, with their matches and saved events, and
 * goes home. The next fetch searches without them.
 */
export async function deletePersonAction(personId: number): Promise<void> {
  const user = await getSignedInUser();
  if (!user || !Number.isInteger(personId)) return;
  const db = getDb(loadConfig().databaseUrl);
  if (await deletePerson(db, user.id, personId)) redirect("/");
}

/**
 * Suggestions for the free text and follows of the user's own person, from
 * what they wrote and starred. Null when signed out, without the language
 * model, or for someone else's person.
 */
export async function suggestAction(
  personId: number,
): Promise<Suggestion[] | null> {
  const user = await getSignedInUser();
  if (!user || !Number.isInteger(personId)) return null;
  const config = loadConfig();
  return suggestFor(
    getDb(config.databaseUrl),
    user.id,
    personId,
    claudeFromConfig(config.languageModel),
    new Date(),
  );
}

/** Remembers a suggestion the user turned down for their own person. */
export async function dismissSuggestionAction(
  personId: number,
  text: string,
): Promise<void> {
  const user = await getSignedInUser();
  if (!user || !Number.isInteger(personId) || typeof text !== "string") return;
  await dismissSuggestion(
    getDb(loadConfig().databaseUrl),
    user.id,
    personId,
    text.slice(0, 200),
  );
}
