import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import type { SignInConfig } from "@/lib/config";
import type { Db } from "@/lib/db/client";
import { authSchema, users } from "@/lib/db/schema";
import { isAllowedEmail } from "./allow-list";

/**
 * Sign-in with Google through Better Auth, with users and sessions in our
 * own Postgres. Only addresses on the allow-list get a user or a session: a
 * Google account that is not on it is refused, and taking an address off the
 * list stops that user's next sign-in (getSignedInUser also checks the list).
 */
export function createAuth(
  config: Extract<SignInConfig, { enabled: true }>,
  db: Db,
) {
  const allowed = (email: string | null | undefined) =>
    isAllowedEmail(email, config.allowedEmails);

  return betterAuth({
    baseURL: config.baseUrl,
    secret: config.secret,
    database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
    socialProviders: {
      google: {
        clientId: config.googleClientId,
        clientSecret: config.googleClientSecret,
        prompt: "select_account",
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => (allowed(user.email) ? undefined : false),
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [user] = await db
              .select({ email: users.email })
              .from(users)
              .where(eq(users.id, session.userId));
            return allowed(user?.email) ? undefined : false;
          },
        },
      },
    },
    // A refused sign-in lands on the home page, with ?error=… for the message.
    onAPIError: { errorURL: `${config.baseUrl}/` },
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
