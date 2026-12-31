import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { getPersonSettings } from "@/lib/people/settings";
import {
  deletePersonAction,
  dismissSuggestionAction,
  savePersonSettingsAction,
  suggestAction,
} from "./actions";
import { SettingsForm } from "./settings-form";

// Typed by hand: the generated PageProps helper only exists after a build,
// and CI type-checks before building.
interface SettingsPageProps {
  params: Promise<{ id: string }>;
}

export default async function SettingsPage({ params }: SettingsPageProps) {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect("/");

  const id = Number((await params).id);
  // Someone else's person looks the same as one that does not exist.
  const config = loadConfig();
  const person = Number.isInteger(id)
    ? await getPersonSettings(getDb(config.databaseUrl), user.id, id)
    : null;
  if (!person) notFound();

  return (
    <SettingsForm
      person={person}
      save={savePersonSettingsAction}
      remove={deletePersonAction}
      languageModel={config.languageModel.enabled}
      suggest={suggestAction}
      dismiss={dismissSuggestionAction}
    />
  );
}
