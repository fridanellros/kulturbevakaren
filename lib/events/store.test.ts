// @vitest-environment node
import { events, people, personEvents, users } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { deleteEndedEvents, deleteEventsNotIn, upsertEvents } from "./store";

const db = setupTestDb();

const monday = new Date("2027-01-04T03:00:00Z");
const tuesday = new Date("2027-01-05T03:00:00Z");

describe("upsertEvents", () => {
  it("inserts new events and counts them as inserted", async () => {
    const result = await upsertEvents(
      db,
      [makeEvent(), makeEvent({ externalId: "event-2" })],
      monday,
    );

    expect(result).toEqual({ inserted: 2, updated: 0 });
    const rows = await db.select().from(events);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      ...makeEvent(),
      firstSeenAt: monday,
      lastSeenAt: monday,
    });
  });

  it("updates an event it already has, without a duplicate, and keeps when it was first seen", async () => {
    await upsertEvents(db, [makeEvent()], monday);

    const result = await upsertEvents(
      db,
      [
        makeEvent({
          title: "En pjäs (extraföreställning)",
          types: ["theatre", "concert"],
          performances: ["2027-01-10T19:00:00+01:00"],
        }),
      ],
      tuesday,
    );

    expect(result).toEqual({ inserted: 0, updated: 1 });
    const rows = await db.select().from(events);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "En pjäs (extraföreställning)",
      types: ["theatre", "concert"],
      performances: ["2027-01-10T19:00:00+01:00"],
      firstSeenAt: monday,
      lastSeenAt: tuesday,
    });
  });

  it("keeps events with the same id from different sources apart", async () => {
    await upsertEvents(
      db,
      [makeEvent(), makeEvent({ source: "tickster" })],
      monday,
    );

    expect(await db.select().from(events)).toHaveLength(2);
  });

  it("saves an event a source gave twice once, as it was given last", async () => {
    const result = await upsertEvents(
      db,
      [
        makeEvent({ externalId: "a", title: "Första" }),
        makeEvent({ externalId: "b" }),
        makeEvent({ externalId: "a", title: "Senare" }),
      ],
      monday,
    );

    expect(result).toEqual({ inserted: 2, updated: 0 });
    const rows = await db.select({ title: events.title }).from(events);
    expect(rows.map((row) => row.title)).toContain("Senare");
    expect(rows).toHaveLength(2);
  });

  it("stores the ticket link, and null when there is none", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({ ticketUrl: "https://www.ticketmaster.se/event/1" }),
        makeEvent({ externalId: "event-2" }),
      ],
      monday,
    );

    const rows = await db.select().from(events).orderBy(events.externalId);
    expect(rows.map((row) => row.ticketUrl)).toEqual([
      "https://www.ticketmaster.se/event/1",
      null,
    ]);
  });

  it("does nothing for an empty list", async () => {
    expect(await upsertEvents(db, [], monday)).toEqual({
      inserted: 0,
      updated: 0,
    });
  });
});

describe("deleteEndedEvents", () => {
  it("deletes events that ended before today and keeps those ending today or later", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({ externalId: "ended", endDate: "2027-01-03" }),
        makeEvent({ externalId: "ends-today", endDate: "2027-01-04" }),
        makeEvent({ externalId: "later", endDate: "2027-02-01" }),
      ],
      monday,
    );

    const deleted = await deleteEndedEvents(db, "2027-01-04");

    expect(deleted).toBe(1);
    const left = await db
      .select({ externalId: events.externalId })
      .from(events);
    expect(left.map((row) => row.externalId).sort()).toEqual([
      "ends-today",
      "later",
    ]);
  });
});

describe("deleteEventsNotIn", () => {
  it("deletes a source's events that are not in the list, and leaves other sources alone", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({ externalId: "kept" }),
        makeEvent({ externalId: "gone" }),
        makeEvent({ source: "other", externalId: "gone" }),
      ],
      monday,
    );

    const deleted = await deleteEventsNotIn(db, "visit-stockholm", ["kept"]);

    expect(deleted).toBe(1);
    const rows = await db
      .select({ source: events.source, externalId: events.externalId })
      .from(events);
    expect(rows).toEqual(
      expect.arrayContaining([
        { source: "visit-stockholm", externalId: "kept" },
        { source: "other", externalId: "gone" },
      ]),
    );
    expect(rows).toHaveLength(2);
  });

  it("keeps an event that someone has saved: a saved match stays until its event ends", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({ externalId: "saved" }),
        makeEvent({ externalId: "matched" }),
      ],
      monday,
    );
    await db
      .insert(users)
      .values({ id: "u1", name: "Anna", email: "anna@example.com" });
    const [person] = await db
      .insert(people)
      .values({
        userId: "u1",
        name: "Liv",
        follows: [],
        interests: [],
        types: [],
      })
      .returning({ id: people.id });
    const rows = await db
      .select({ id: events.id, externalId: events.externalId })
      .from(events);
    await db.insert(personEvents).values(
      rows.map((row) => ({
        personId: person!.id,
        eventId: row.id,
        reasons: [],
        firstSeenAt: monday,
        saved: row.externalId === "saved",
      })),
    );

    expect(await deleteEventsNotIn(db, "visit-stockholm", [])).toBe(1);
    expect(
      await db.select({ externalId: events.externalId }).from(events),
    ).toEqual([{ externalId: "saved" }]);
    expect(
      await db.select({ saved: personEvents.saved }).from(personEvents),
    ).toEqual([{ saved: true }]);
  });

  it("deletes all of a source's events when the list is empty", async () => {
    await upsertEvents(db, [makeEvent()], monday);

    expect(await deleteEventsNotIn(db, "visit-stockholm", [])).toBe(1);
  });
});
