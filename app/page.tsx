import { connection } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { type FetchRunView, getLatestFetchRun } from "@/lib/jobs/fetch-runs";
import { listPeople } from "@/lib/people/people";
import { Home } from "./home";

// Typed by hand: the generated PageProps helper only exists after a build,
// and CI type-checks before building.
interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  // Render per request, with the database as it is now (not at build time).
  await connection();
  const user = await getSignedInUser();
  const { error } = await searchParams;
  return (
    <Home
      user={user}
      signIn={loadConfig().signIn.enabled ? "on" : "off"}
      signInError={typeof error === "string" ? error : undefined}
      lastRun={user ? await readLastRun() : null}
      people={
        user ? await listPeople(getDb(loadConfig().databaseUrl), user.id) : []
      }
    />
  );
}

/** The latest fetch run, or "unavailable" so the page still renders if the database is down. */
async function readLastRun(): Promise<FetchRunView | null | "unavailable"> {
  try {
    return await getLatestFetchRun(getDb(loadConfig().databaseUrl));
  } catch (error) {
    console.error("Could not read the latest fetch run:", error);
    return "unavailable";
  }
}
