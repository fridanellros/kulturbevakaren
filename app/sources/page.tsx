import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { getSwitchedOff } from "@/lib/sources/account-sources";
import { SOURCES } from "@/lib/sources/registry";
import { saveSourcesAction } from "./actions";
import { SourcesForm } from "./sources-form";

export default async function SourcesPage() {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect("/");

  const switchedOff = await getSwitchedOff(
    getDb(loadConfig().databaseUrl),
    user.id,
  );
  return (
    <SourcesForm
      sources={SOURCES.map(({ id, name, region }) => ({ id, name, region }))}
      switchedOff={switchedOff}
      save={saveSourcesAction}
    />
  );
}
