// @vitest-environment node
import { redirect } from "next/navigation";
import { inject } from "vitest";
import { getSignedInUser } from "@/lib/auth/session";
import { people, personEvents, users } from "@/lib/db/schema";
import { upsertEvents } from "@/lib/events/store";
import { makeEvent } from "@/test/factories";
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

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields))
    for (const one of [value].flat()) data.append(key, one);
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
    const typed = {
      name: " ",
      gift: "on",
      giftDate: "",
      freeText: "Opera",
      follows: ["Cirkus Cirkör"],
    };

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

  it("saves the birth year, for age limits", async () => {
    await expect(
      createPersonAction({}, form({ name: "Liv", birthYear: "2016" })),
    ).rejects.toThrow("redirect to /");

    expect(
      (await db.select().from(people)).map(({ birthYear }) => birthYear),
    ).toEqual([2016]);
  });

  it("gives the new person their matches among the stored events at once", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          title: "Nils Landgren Funk Unit",
          endDate: "2099-01-01",
        }),
      ],
      new Date(),
    );

    await expect(
      createPersonAction(
        {},
        form({ name: "Mormor", follows: ["Nils Landgren"] }),
      ),
    ).rejects.toThrow("redirect to /");

    expect(await db.select().from(personEvents)).toHaveLength(1);
  });
});
