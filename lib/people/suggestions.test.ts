// @vitest-environment node
import { and, eq } from "drizzle-orm";
import { events, people, personEvents, users } from "@/lib/db/schema";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { upsertEvents } from "@/lib/events/store";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { fakeModel } from "@/test/fake-model";
import { updateMatches } from "./matches";
import { createPerson } from "./people";
import { dismissSuggestion, suggestFor } from "./suggestions";

const db = setupTestDb();
const now = new Date("2027-01-05T09:00:00Z");

const ANSWER = {
  suggestions: [
    {
      kind: "interest",
      text: "storband",
      why: "Du har stjärnmärkt två storbandskonserter.",
      direction: "more",
    },
    {
      kind: "follow",
      text: "Nils Landgren",
      why: "Redan följd: lämnas bort.",
      direction: "more",
    },
    {
      kind: "interest",
      text: "nycirkus",
      why: "Något nytt: Exempelcirkusen spelar i närheten.",
      direction: "new",
    },
  ],
};

describe("suggestFor", () => {
  let personId: number;

  beforeEach(async () => {
    await db
      .insert(users)
      .values({ id: "u1", name: "Anna", email: "anna@example.com" });
    personId = await createPerson(
      db,
      "u1",
      { name: "Liv", giftDate: null, ...PERSON_TEMPLATE },
      now,
    );
    await upsertEvents(
      db,
      [
        makeEvent({ externalId: "a", title: "Nils Landgren Funk Unit" }),
        makeEvent({
          externalId: "b",
          title: "Exempelcirkusen",
          types: ["circus"],
        }),
      ],
      now,
    );
    await updateMatches(db, now);
    const [starred] = await db
      .select({ id: events.id })
      .from(events)
      .where(eq(events.externalId, "a"));
    await db
      .update(personEvents)
      .set({ saved: true })
      .where(
        and(
          eq(personEvents.personId, personId),
          eq(personEvents.eventId, starred!.id),
        ),
      );
  });

  it("asks from the free text, the follows, the starred events and something nearby that is not matched; never offers what the person already has", async () => {
    const { model, prompts } = fakeModel(ANSWER);

    const suggestions = await suggestFor(db, "u1", personId, model, now);

    expect(prompts[0]).toContain("Nils Landgren Funk Unit");
    expect(prompts[0]).toContain("Exempelcirkusen");
    expect(suggestions?.map((s) => s.text)).toEqual(["storband", "nycirkus"]);
  });

  it("does not offer a suggestion again once it is turned down, and tells the model", async () => {
    await dismissSuggestion(db, "u1", personId, "storband");
    const { model, prompts } = fakeModel(ANSWER);

    const suggestions = await suggestFor(db, "u1", personId, model, now);

    expect(suggestions?.map((s) => s.text)).toEqual(["nycirkus"]);
    expect(prompts[0]).toContain("storband");
    const [row] = await db.select().from(people);
    expect(row?.dismissedSuggestions).toEqual(["storband"]);
  });

  it("gives nothing without a model, or for someone else's person", async () => {
    expect(await suggestFor(db, "u1", personId, null, now)).toBeNull();
    expect(
      await suggestFor(db, "u2", personId, fakeModel(ANSWER).model, now),
    ).toBeNull();
    expect(await dismissSuggestion(db, "u2", personId, "x")).toBe(false);
  });
});
