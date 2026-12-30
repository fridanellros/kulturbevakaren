import { connection } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { type FetchRunView, getLatestFetchRun } from "@/lib/jobs/fetch-runs";
import { claudeFromConfig } from "@/lib/llm/claude";
import { updateMatches } from "@/lib/people/matches";
import { ensureSelf, listPeople } from "@/lib/people/people";
import type { SignedInUser } from "@/lib/auth/session";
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
      people={user ? await readPeople(user) : []}
    />
  );
}

/**
 * The user's people, after creating their own person ("Du") on their first
 * visit, with its matches among the stored events. Once per user.
 */
async function readPeople(user: SignedInUser) {
  const config = loadConfig();
  const db = getDb(config.databaseUrl);
  const now = new Date();
  const created = await ensureSelf(
    db,
    user,
    now,
    claudeFromConfig(config.languageModel),
  );
  if (created !== null) await updateMatches(db, now, { personId: created });
  return listPeople(db, user.id, now);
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
