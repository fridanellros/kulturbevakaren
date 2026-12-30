// @vitest-environment node
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { after } from "next/server";
import { inject } from "vitest";
import { getSignedInUser } from "@/lib/auth/session";
import { fetchRuns, people, personEvents, users } from "@/lib/db/schema";
import { upsertEvents } from "@/lib/events/store";
import { createPerson } from "@/lib/people/people";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { deletePersonAction, savePersonSettingsAction } from "./actions";

vi.mock("@/lib/auth/session", () => ({ getSignedInUser: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect to ${url}`);
  }),
}));
// Collects what would run after the response, so a test can run it.
vi.mock("next/server", () => ({ after: vi.fn() }));
// Never call a real source from a test.
vi.mock("@/lib/sources/registry", () => ({
  resolveSources: () => [
    {
      id: "fake",
      name: "Fake source",
      status: "enabled",
      fetchEvents: async () => [],
    },
  ],
  SOURCES: [],
}));

const db = setupTestDb();
let personId: number;

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  data.set("personId", String(personId));
  for (const [key, value] of Object.entries(fields))
    for (const item of [value].flat()) data.append(key, item);
  return data;
}

const valid = {
  name: "Liv",
  freeText: "jazz",
  follows: ["Cirkus Cirkör"],
};

beforeEach(async () => {
  vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
  vi.mocked(after).mockClear();
  vi.mocked(getSignedInUser).mockResolvedValue({
    id: "u1",
    name: "Anna",
    email: "anna@example.com",
  });
  await db.insert(users).values([
    { id: "u1", name: "Anna", email: "anna@example.com" },
    { id: "u2", name: "Bo", email: "bo@example.com" },
  ]);
  personId = await createPerson(
    db,
    "u1",
    { name: "Liv", giftDate: null, ...PERSON_TEMPLATE },
    new Date(),
  );
});

const follows = async () => (await db.select().from(people))[0]?.follows;

describe("savePersonSettingsAction", () => {
  it("refuses when nobody is signed in, and changes nothing", async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);

    expect(await savePersonSettingsAction({}, form(valid))).toEqual({
      status: "unauthorized",
    });
    expect(await follows()).toEqual(["Nils Landgren"]);
  });

  it("refuses another user's person", async () => {
    vi.mocked(getSignedInUser).mockResolvedValue({
      id: "u2",
      name: "Bo",
      email: "bo@example.com",
    });

    expect(await savePersonSettingsAction({}, form(valid))).toEqual({
      status: "notFound",
    });
    expect(await follows()).toEqual(["Nils Landgren"]);
  });

  it("returns the errors and what was typed, and changes nothing", async () => {
    const typed = { ...valid, name: "" };

    expect(await savePersonSettingsAction({}, form(typed))).toEqual({
      errors: { name: "Skriv ett namn." },
      values: {
        name: "",
        freeText: "jazz",
        follows: ["Cirkus Cirkör"],
      },
    });
    expect(await follows()).toEqual(["Nils Landgren"]);
    expect(after).not.toHaveBeenCalled();
  });

  it("saves, updates the matches at once, fetches afterwards and shows the events", async () => {
    await upsertEvents(
      db,
      [makeEvent({ title: "Cirkus Cirkör", endDate: "2099-01-01" })],
      new Date(),
    );

    await expect(
      savePersonSettingsAction({}, form({ ...valid, followsElsewhere: "on" })),
    ).rejects.toThrow(`redirect to /people/${personId}`);

    expect(redirect).toHaveBeenCalledWith(`/people/${personId}`);
    expect(await follows()).toEqual(["Cirkus Cirkör"]);
    expect(await db.select().from(personEvents)).toHaveLength(1);
    const [saved] = await db
      .select({ followsElsewhere: people.followsElsewhere })
      .from(people)
      .where(eq(people.id, personId));
    expect(saved?.followsElsewhere).toBe(true);

    // The fetch runs after the response: run what was handed to after().
    expect(after).toHaveBeenCalledTimes(1);
    const fetchAfterwards = vi.mocked(after).mock
      .calls[0]?.[0] as () => Promise<void>;
    await fetchAfterwards();
    expect(await db.select().from(fetchRuns)).toHaveLength(1);
  });
});

describe("deletePersonAction", () => {
  it("deletes the person and goes home", async () => {
    await expect(deletePersonAction(personId)).rejects.toThrow("redirect to /");

    expect(await db.select().from(people)).toEqual([]);
  });

  it("deletes nothing when nobody is signed in, or for another user", async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);
    await deletePersonAction(personId);
    vi.mocked(getSignedInUser).mockResolvedValue({
      id: "u2",
      name: "Bo",
      email: "bo@example.com",
    });
    await deletePersonAction(personId);

    expect(await db.select().from(people)).toHaveLength(1);
  });
});
