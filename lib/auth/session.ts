import { headers } from "next/headers";
import { cache } from "react";
import { loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { isAllowedEmail } from "./allow-list";
import { type Auth, createAuth } from "./auth";

/** What the app knows about the signed-in user. Nothing more is passed on. */
export interface SignedInUser {
  id: string;
  name: string;
  email: string;
}

type GetSession = (
  headers: Headers,
) => Promise<{ user: SignedInUser } | null | undefined>;

/**
 * Who is signed in, given Better Auth's session lookup. Fails closed: no
 * session, an address no longer on the list, or an error all mean nobody.
 */
export async function readSignedInUser(
  getSession: GetSession,
  requestHeaders: Headers,
  allowedEmails: string[],
): Promise<SignedInUser | null> {
  try {
    const session = await getSession(requestHeaders);
    if (!session || !isAllowedEmail(session.user.email, allowedEmails)) {
      return null;
    }
    const { id, name, email } = session.user;
    return { id, name, email };
  } catch (error) {
    console.error("Could not read the session:", error);
    return null;
  }
}

let shared: { key: string; auth: Auth } | undefined;

/** Better Auth for this server, or null when sign-in is switched off. */
export function getAuth(): Auth | null {
  const config = loadConfig();
  if (!config.signIn.enabled) return null;
  const key = JSON.stringify([config.signIn, config.databaseUrl]);
  if (shared?.key !== key) {
    shared = {
      key,
      auth: createAuth(config.signIn, getDb(config.databaseUrl)),
    };
  }
  return shared.auth;
}

/**
 * The data access layer's sign-in check: who is signed in for this request,
 * or null. Call it wherever sign-in matters (pages, Server Actions), not in
 * layouts. Memoized per request.
 */
export const getSignedInUser = cache(async (): Promise<SignedInUser | null> => {
  const config = loadConfig();
  const auth = getAuth();
  if (!auth || !config.signIn.enabled) return null;
  return readSignedInUser(
    (requestHeaders) => auth.api.getSession({ headers: requestHeaders }),
    await headers(),
    config.signIn.allowedEmails,
  );
});
