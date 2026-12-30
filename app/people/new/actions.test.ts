// @vitest-environment node
import { redirect } from "next/navigation";
import { inject } from "vitest";
import { getSignedInUser } from "@/lib/auth/session";
import { people, users } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { createPersonAction } from "./actions";

vi.mock("@/lib/auth/session", () => ({ getSignedInUser: vi.fn() }));
// The real redirect throws to stop the action; so does this one.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect to ${url}`);
  }),
}));

const db = setupTestDb();

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("createPersonAction", () => {
  beforeEach(async () => {
    vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
    await db
      .insert(users)
      .values({ id: "u1", name: "Anna", email: "anna@example.com" });
    vi.mocked(getSignedInUser).mockResolvedValue({
      id: "u1",
      name: "Anna",
      email: "anna@example.com",
    });
  });

  it("refuses when nobody is signed in, and stores nothing", async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);

    expect(await createPersonAction({}, form({ name: "Mormor" }))).toEqual({
      status: "unauthorized",
    });
    expect(await db.select().from(people)).toEqual([]);
  });

  it("returns the errors and what was typed, and stores nothing", async () => {
    const typed = { name: " ", gift: "on", giftDate: "", freeText: "Opera" };

    expect(await createPersonAction({}, form(typed))).toEqual({
      errors: { name: "Skriv ett namn.", giftDate: "Välj ett datum." },
      values: typed,
    });
    expect(await db.select().from(people)).toEqual([]);
  });

  it("creates the person for the signed-in user and goes home", async () => {
    await expect(
      createPersonAction({}, form({ name: "Mormor", freeText: "Opera" })),
    ).rejects.toThrow("redirect to /");

    expect(redirect).toHaveBeenCalledWith("/");
    expect(
      (await db.select().from(people)).map(({ userId, name }) => ({
        userId,
        name,
      })),
    ).toEqual([{ userId: "u1", name: "Mormor" }]);
  });
});
