// @vitest-environment node
import { events } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { deleteEndedEvents, upsertEvents } from "./store";
import type { CulturalEvent } from "./types";

const db = setupTestDb();

function makeEvent(overrides: Partial<CulturalEvent> = {}): CulturalEvent {
  return {
    source: "visit-stockholm",
    externalId: "event-1",
    title: "En pjäs",
    description: "Om en pjäs.",
    venueName: "En scen",
    city: "Stockholm",
    startDate: "2027-01-10",
    endDate: "2027-01-12",
    url: "https://example.com/pjas",
    types: ["theatre"],
    ...overrides,
  };
}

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
