// @vitest-environment node
import { events, fetchRuns } from "@/lib/db/schema";
import { upsertEvents } from "@/lib/events/store";
import type { CulturalEvent } from "@/lib/events/types";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { runFetchJob } from "./fetch-job";

const db = setupTestDb();

// 04:00 in Stockholm on 2027-01-04.
const now = () => new Date("2027-01-04T03:00:00Z");

async function storeEndedEvent() {
  await upsertEvents(
    db,
    [makeEvent({ externalId: "ended", endDate: "2027-01-03" })],
    new Date("2027-01-01T03:00:00Z"),
  );
}

describe("runFetchJob", () => {
  it("stores the fetched events, deletes ended ones and records the run", async () => {
    await storeEndedEvent();
    const fetchEvents = async () => [
      makeEvent({ externalId: "a" }),
      makeEvent({ externalId: "b" }),
    ];

    const result = await runFetchJob(db, { fetchEvents, now });

    expect(result).toEqual({
      status: "succeeded",
      inserted: 2,
      updated: 0,
      deleted: 1,
    });
    const stored = await db
      .select({ externalId: events.externalId })
      .from(events);
    expect(stored.map((row) => row.externalId).sort()).toEqual(["a", "b"]);
    expect(await db.select().from(fetchRuns)).toEqual([
      expect.objectContaining({
        status: "succeeded",
        startedAt: now(),
        finishedAt: now(),
        inserted: 2,
        updated: 0,
        deleted: 1,
        error: null,
      }),
    ]);
  });

  it("records a failed run and deletes nothing when the fetch fails", async () => {
    await storeEndedEvent();
    const fetchEvents = async (): Promise<CulturalEvent[]> => {
      throw new Error("Visit Stockholm: HTTP 503");
    };

    const result = await runFetchJob(db, { fetchEvents, now });

    expect(result).toEqual({
      status: "failed",
      error: "Visit Stockholm: HTTP 503",
    });
    expect(await db.select().from(events)).toHaveLength(1);
    expect(await db.select().from(fetchRuns)).toEqual([
      expect.objectContaining({
        status: "failed",
        finishedAt: now(),
        error: "Visit Stockholm: HTTP 503",
      }),
    ]);
  });

  it("skips a run while another one is going, and runs again afterwards", async () => {
    let finishFirstFetch = () => {};
    const slowFetch = () =>
      new Promise<CulturalEvent[]>((resolve) => {
        finishFirstFetch = () => resolve([makeEvent()]);
      });
    const fastFetch = async () => [makeEvent()];

    const first = runFetchJob(db, { fetchEvents: slowFetch, now });
    // The first run has taken the lock once its row exists.
    await vi.waitFor(async () =>
      expect(await db.select().from(fetchRuns)).toHaveLength(1),
    );

    expect(await runFetchJob(db, { fetchEvents: fastFetch, now })).toEqual({
      status: "skipped",
    });

    finishFirstFetch();
    expect((await first).status).toBe("succeeded");
    expect(
      (await runFetchJob(db, { fetchEvents: fastFetch, now })).status,
    ).toBe("succeeded");
    expect(await db.select().from(fetchRuns)).toHaveLength(2);
  });
});
