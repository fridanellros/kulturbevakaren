"use server";

import { redirect } from "next/navigation";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { claudeFromConfig } from "@/lib/llm/claude";
import { updateMatches } from "@/lib/people/matches";
import {
  createPerson,
  type NewPerson,
  parseNewPerson,
} from "@/lib/people/people";

const FIELDS = [
  "name",
  "gift",
  "giftDate",
  "freeText",
  "birthYear",
  "region",
] as const;

/** What the form shows after a submit that did not create anyone. */
export interface NewPersonState {
  status?: "unauthorized";
  errors?: Partial<Record<keyof NewPerson, string>>;
  /** What was typed, so the form keeps it. */
  values?: Partial<Record<(typeof FIELDS)[number], string>> & {
    follows?: string[];
  };
}

/**
 * Creates a person for the signed-in user from the "Ny person" form (the
 * free text read by the language model when it is on), finds their matches
 * among the stored events, then goes home. Checks sign-in itself, as any
 * Server Action can be called with a plain POST.
 */
export async function createPersonAction(
  _previous: NewPersonState,
  formData: FormData,
): Promise<NewPersonState> {
  const user = await getSignedInUser();
  if (!user) return { status: "unauthorized" };

  const values: NewPersonState["values"] = {};
  for (const field of FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value;
  }
  values.follows = formData
    .getAll("follows")
    .filter((value): value is string => typeof value === "string");
  const now = new Date();
  const parsed = parseNewPerson(values, now);
  if (!parsed.ok) return { errors: parsed.errors, values };

  const config = loadConfig();
  const db = getDb(config.databaseUrl);
  const personId = await createPerson(
    db,
    user.id,
    parsed.person,
    now,
    claudeFromConfig(config.languageModel),
  );
  // From what is already stored; the next fetch adds what is new.
  await updateMatches(db, now, { personId });
  redirect("/");
}
