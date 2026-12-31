import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { getPersonEvents } from "@/lib/people/person-events";
import { markViewedAction, toggleSavedAction } from "./actions";
import { PersonEvents } from "./person-events";

// Typed by hand: the generated PageProps helper only exists after a build,
// and CI type-checks before building.
interface PersonEventsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PersonEventsPage({
  params,
  searchParams,
}: PersonEventsPageProps) {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect("/");

  const id = Number((await params).id);
  // Someone else's person looks the same as one that does not exist.
  const view = Number.isInteger(id)
    ? await getPersonEvents(
        getDb(loadConfig().databaseUrl),
        user.id,
        id,
        new Date(),
      )
    : null;
  if (!view) notFound();

  const { visa } = await searchParams;
  return (
    <PersonEvents
      view={view}
      tab={visa === "sparade" || visa === "nya" ? visa : "alla"}
      toggleSaved={toggleSavedAction}
      markViewed={markViewedAction}
    />
  );
}
