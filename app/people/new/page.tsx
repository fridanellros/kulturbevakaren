import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSignedInUser } from "@/lib/auth/session";
import { loadConfig } from "@/lib/config";
import { createPersonAction } from "./actions";
import { NewPersonForm } from "./new-person-form";

export default async function NewPersonPage() {
  await connection();
  // Only the action stores anything, and it checks sign-in itself; this only
  // spares a signed-out visitor a form they cannot use.
  if (!(await getSignedInUser())) redirect("/");
  return (
    <NewPersonForm
      createPerson={createPersonAction}
      languageModel={loadConfig().languageModel.enabled}
    />
  );
}
