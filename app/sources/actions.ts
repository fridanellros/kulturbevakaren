"use server";

import { redirect } from "next/navigation";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { setSwitchedOff } from "@/lib/sources/account-sources";
import { SOURCES } from "@/lib/sources/registry";

/**
 * Saves the account's sources: every known source that is not ticked is
 * switched off. Matches are kept: the
 * account's people are shown none from the sources it switched off. The job
 * does not read a source that every account has switched off. Checks sign-in itself, as any Server Action can be called directly.
 */
export async function saveSourcesAction(formData: FormData): Promise<void> {
  const user = await getSignedInUser();
  if (!user) redirect("/");
  const on = new Set(formData.getAll("on"));
  const db = getDb(loadConfig().databaseUrl);
  await setSwitchedOff(
    db,
    user.id,
    SOURCES.filter((source) => !on.has(source.id)).map((source) => source.id),
  );
  redirect("/");
}
