"use server";

import { refresh } from "next/cache";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { markEventsViewed, setSaved } from "@/lib/people/person-events";

// Server Actions can be called with a plain POST, so each checks sign-in, and
// the data functions only touch the signed-in user's own people.

/**
 * The star: the form sends the person, the event (and the same night from
 * other sources, shown as one card) and the new state.
 */
export async function toggleSavedAction(formData: FormData): Promise<void> {
  const user = await getSignedInUser();
  if (!user) return;
  const personId = Number(formData.get("personId"));
  const eventIds = formData.getAll("eventId").map(Number);
  if (
    !Number.isInteger(personId) ||
    eventIds.length === 0 ||
    !eventIds.every(Number.isInteger)
  )
    return;

  await setSaved(
    getDb(loadConfig().databaseUrl),
    user.id,
    personId,
    eventIds,
    formData.get("saved") === "true",
  );
  refresh();
}

/** Called when the events screen has been shown: later matches count as new. */
export async function markViewedAction(personId: number): Promise<void> {
  const user = await getSignedInUser();
  if (!user || !Number.isInteger(personId)) return;
  await markEventsViewed(
    getDb(loadConfig().databaseUrl),
    user.id,
    personId,
    new Date(),
  );
}
