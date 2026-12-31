// @vitest-environment node
import { eq } from "drizzle-orm";
import { events } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { fakeModel } from "@/test/fake-model";
import { writeOneLiners } from "./one-liners";
import { upsertEvents } from "./store";

const db = setupTestDb();
const monday = new Date("2027-01-04T03:00:00Z");

const stored = () =>
  db
    .select({
      externalId: events.externalId,
      oneLiner: events.oneLiner,
      oneLinerOf: events.oneLinerOf,
    })
    .from(events)
    .orderBy(events.externalId);

describe("writeOneLiners", () => {
  it("writes a one-liner from the venue's text and stores only the sentence and a hash of the text", async () => {
    const event = makeEvent({
      sourceText: "Exempeltext om en pjäs för hela familjen, 50 minuter.",
    });
    await upsertEvents(db, [event], monday);
    const { model, prompts } = fakeModel({
      oneLiner: "Kort familjepjäs på knappt en timme.",
      minAge: null,
    });

    const result = await writeOneLiners(db, model, [event]);

    expect(result).toEqual({ written: 1, failed: 0 });
    expect(prompts[0]).toContain("Exempeltext om en pjäs");
    const [row] = await stored();
    expect(row?.oneLiner).toBe("Kort familjepjäs på knappt en timme.");
    expect(row?.oneLinerOf).toMatch(/^[0-9a-f]{16,}$/);
    expect(JSON.stringify(await db.select().from(events))).not.toContain(
      "Exempeltext",
    );
  });

  it("asks nothing without the source's text, even when the event has a description (such as Dramaten's categories)", async () => {
    const event = makeEvent({ description: "Barn & unga" });
    await upsertEvents(db, [event], monday);
    const { model, prompts } = fakeModel({
      oneLiner: "En mening.",
      minAge: null,
    });

    await writeOneLiners(db, model, [event]);

    expect(prompts).toHaveLength(0);
  });

  it("stores the age limit the text gives, with the one-liner", async () => {
    const event = makeEvent({ sourceText: "Exempeltext. Åldersgräns 18 år." });
    await upsertEvents(db, [event], monday);
    const { model } = fakeModel({ oneLiner: "En mening.", minAge: 18 });

    await writeOneLiners(db, model, [event]);

    const [row] = await db.select({ minAge: events.minAge }).from(events);
    expect(row?.minAge).toBe(18);
  });

  it("asks for the types too when the source cannot tell them, and keeps them when the event is stored again", async () => {
    const event = makeEvent({
      types: ["concert", "theatre", "exhibition"],
      typesFromText: true,
      sourceText: "Exempeltext om en julkonsert med kör.",
    });
    const plain = makeEvent({
      externalId: "event-2",
      sourceText: "Exempeltext.",
    });
    await upsertEvents(db, [event, plain], monday);
    const { model, prompts } = fakeModel((prompt) =>
      prompt.includes("julkonsert")
        ? { oneLiner: "En mening.", minAge: null, types: ["concert"] }
        : { oneLiner: "En mening.", minAge: null },
    );

    await writeOneLiners(db, model, [event, plain]);
    // Stored again by the next fetch, with the source's guess.
    await upsertEvents(db, [event, plain], monday);

    const rows = await db
      .select({ externalId: events.externalId, readTypes: events.readTypes })
      .from(events)
      .orderBy(events.externalId);
    expect(rows).toEqual([
      { externalId: "event-1", readTypes: ["concert"] },
      { externalId: "event-2", readTypes: null },
    ]);
    expect(prompts[0]).toContain("Typ: okänd");
  });

  it("stores the names the text gives, so follows find them", async () => {
    const event = makeEvent({
      sourceText: "Exempeltext. Orkestern spelar Sibelius.",
    });
    await upsertEvents(db, [event], monday);
    const { model } = fakeModel({
      oneLiner: "En mening.",
      minAge: null,
      names: ["Jean Sibelius", " ", "Jean Sibelius"],
    });

    await writeOneLiners(db, model, [event]);
    await upsertEvents(db, [event], monday);

    const [row] = await db.select({ names: events.names }).from(events);
    expect(row?.names).toEqual(["Jean Sibelius"]);
  });

  it("asks again only when the text has changed", async () => {
    const event = makeEvent({ sourceText: "Första texten." });
    await upsertEvents(db, [event], monday);
    const { model, prompts } = fakeModel({
      oneLiner: "En mening.",
      minAge: null,
    });

    await writeOneLiners(db, model, [event]);
    expect(await writeOneLiners(db, model, [event])).toEqual({
      written: 0,
      failed: 0,
    });
    await writeOneLiners(db, model, [
      { ...event, sourceText: "Andra texten." },
    ]);

    expect(prompts).toHaveLength(2);
  });

  it("asks nothing for an event without text, or one that is no longer stored", async () => {
    const empty = makeEvent({ externalId: "empty", sourceText: " " });
    await upsertEvents(db, [empty], monday);
    const { model, prompts } = fakeModel({
      oneLiner: "En mening.",
      minAge: null,
    });

    await writeOneLiners(db, model, [
      empty,
      makeEvent({ externalId: "gone", sourceText: "Text." }),
    ]);

    expect(prompts).toHaveLength(0);
  });

  it("remembers that a text said too little, so it is not asked again", async () => {
    const event = makeEvent({ sourceText: "Kort." });
    await upsertEvents(db, [event], monday);
    const { model, prompts } = fakeModel({ oneLiner: "", minAge: null });

    await writeOneLiners(db, model, [event]);
    await writeOneLiners(db, model, [event]);

    expect(prompts).toHaveLength(1);
    expect((await stored())[0]?.oneLiner).toBeNull();
  });

  it("counts a failure, keeps the others, and tries the failed one again next time", async () => {
    const items = [
      makeEvent({ externalId: "a", sourceText: "Text som fungerar." }),
      makeEvent({ externalId: "b", sourceText: "Text som misslyckas." }),
    ];
    await upsertEvents(db, items, monday);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failing = fakeModel((prompt) =>
      prompt.includes("misslyckas")
        ? new Error("overloaded")
        : { oneLiner: "En mening.", minAge: null },
    );

    expect(await writeOneLiners(db, failing.model, items)).toEqual({
      written: 1,
      failed: 1,
    });
    expect(String(warn.mock.calls)).not.toContain("misslyckas");
    warn.mockRestore();

    const working = fakeModel({ oneLiner: "Nu gick det.", minAge: null });
    await writeOneLiners(db, working.model, items);
    expect(working.prompts).toHaveLength(1);
    expect(await stored()).toMatchObject([
      { externalId: "a", oneLiner: "En mening." },
      { externalId: "b", oneLiner: "Nu gick det." },
    ]);
  });

  it("writes at most `limit` in a run; the rest wait for the next", async () => {
    const items = ["a", "b", "c"].map((id) =>
      makeEvent({ externalId: id, sourceText: `Text ${id}.` }),
    );
    await upsertEvents(db, items, monday);
    const { model, prompts } = fakeModel({
      oneLiner: "En mening.",
      minAge: null,
    });

    expect(await writeOneLiners(db, model, items, { limit: 2 })).toEqual({
      written: 2,
      failed: 0,
    });
    await writeOneLiners(db, model, items, { limit: 2 });

    expect(prompts).toHaveLength(3);
  });

  it("keeps a written one-liner when the event is stored again", async () => {
    const event = makeEvent({ sourceText: "Text." });
    await upsertEvents(db, [event], monday);
    await writeOneLiners(
      db,
      fakeModel({ oneLiner: "En mening.", minAge: null }).model,
      [event],
    );

    await upsertEvents(db, [{ ...event, title: "Ny titel" }], monday);

    const [row] = await db
      .select({ oneLiner: events.oneLiner })
      .from(events)
      .where(eq(events.externalId, event.externalId));
    expect(row?.oneLiner).toBe("En mening.");
  });
});
