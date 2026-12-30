// @vitest-environment node
import type { SignInConfig } from "@/lib/config";
import { sessions, users } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { createAuth } from "./auth";

const db = setupTestDb();

const signIn = (
  allowedEmails: string[],
): Extract<SignInConfig, { enabled: true }> => ({
  enabled: true,
  googleClientId: "client-id",
  googleClientSecret: "client-secret",
  secret: "x".repeat(32),
  baseUrl: "http://localhost:3000",
  allowedEmails,
});

/** As a sign-in with Google passes it. */
const fromGoogle = { method: "oauth", oauth: { providerId: "google" } };

/** Better Auth's own functions, the ones sign-in with Google ends up in. */
async function internal(allowedEmails: string[]) {
  return (await createAuth(signIn(allowedEmails), db).$context).internalAdapter;
}

describe("createAuth", () => {
  it("creates a user whose address is on the list", async () => {
    const adapter = await internal(["anna@example.com"]);

    await adapter.createUser(
      { name: "Anna", email: "Anna@Example.com" },
      fromGoogle,
    );

    expect(await db.select({ email: users.email }).from(users)).toHaveLength(1);
  });

  it("refuses to create a user whose address is not on the list", async () => {
    const adapter = await internal(["anna@example.com"]);

    await adapter
      .createUser({ name: "Eve", email: "eve@example.com" }, fromGoogle)
      .catch(() => null);

    expect(await db.select().from(users)).toEqual([]);
  });

  it("refuses a new session for a user who has been taken off the list", async () => {
    const before = await internal(["anna@example.com"]);
    const anna = await before.createUser(
      {
        name: "Anna",
        email: "anna@example.com",
      },
      fromGoogle,
    );
    const after = await internal(["bo@example.com"]);

    await after.createSession(anna.id).catch(() => null);

    expect(await db.select().from(sessions)).toEqual([]);
  });

  it("gives a session to a user on the list", async () => {
    const adapter = await internal(["anna@example.com"]);
    const anna = await adapter.createUser(
      {
        name: "Anna",
        email: "anna@example.com",
      },
      fromGoogle,
    );

    await adapter.createSession(anna.id);

    expect(await db.select().from(sessions)).toHaveLength(1);
  });
});
