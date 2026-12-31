// @vitest-environment node
import { refresh } from "next/cache";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { inject } from "vitest";
import { getSignedInUser } from "@/lib/auth/session";
import { people, personEvents, users } from "@/lib/db/schema";
import { upsertEvents } from "@/lib/events/store";
import { updateMatches } from "@/lib/people/matches";
import { createPerson } from "@/lib/people/people";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { markViewedAction, toggleSavedAction } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSignedInUser: vi.fn() }));

const db = setupTestDb();
let personId: number;

function star(saved: boolean): FormData {
  const data = new FormData();
  data.set("personId", String(personId));
  data.set("eventId", "1");
  data.set("saved", String(saved));
  return data;
}

const isSaved = async () =>
  (await db.select().from(personEvents)).map((match) => match.saved);

beforeEach(async () => {
  vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
  vi.mocked(refresh).mockClear();
  vi.mocked(getSignedInUser).mockResolvedValue({
    id: "u1",
    name: "Anna",
    email: "anna@example.com",
  });
  await db
    .insert(users)
    .values({ id: "u1", name: "Anna", email: "anna@example.com" });
  personId = await createPerson(
    db,
    "u1",
    { name: "Liv", giftDate: null, ...PERSON_TEMPLATE },
    new Date(),
  );
  await upsertEvents(
    db,
    [makeEvent({ title: "Nils Landgren Funk Unit", endDate: "2099-01-01" })],
    new Date(),
  );
  await updateMatches(db, new Date());
});

describe("toggleSavedAction", () => {
  it("saves every listing of a card that two sources list", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          source: "united-stage",
          externalId: "turne",
          title: "Nils Landgren Funk Unit",
          endDate: "2099-01-01",
        }),
      ],
      new Date(),
    );
    await updateMatches(db, new Date());
    const data = star(true);
    data.append("eventId", "2");

    await toggleSavedAction(data);

    expect(await isSaved()).toEqual([true, true]);
  });

  it("saves the event and shows the page again", async () => {
    await toggleSavedAction(star(true));

    expect(await isSaved()).toEqual([true]);
    expect(refresh).toHaveBeenCalled();
  });

  it("changes nothing when nobody is signed in", async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);

    await toggleSavedAction(star(true));

    expect(await isSaved()).toEqual([false]);
  });
});

describe("markViewedAction", () => {
  it("notes that the signed-in user has seen the events", async () => {
    await markViewedAction(personId);

    const [person] = await db.select().from(people);
    expect(person?.eventsViewedAt).toBeInstanceOf(Date);
  });

  it("changes nothing when nobody is signed in", async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);

    await markViewedAction(personId);

    const [person] = await db.select().from(people);
    expect(person?.eventsViewedAt).toBeNull();
  });
});
