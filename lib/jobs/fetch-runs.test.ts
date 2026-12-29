// @vitest-environment node
import { fetchRuns } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { getLatestFetchRun } from "./fetch-runs";

const db = setupTestDb();

const now = new Date("2026-12-29T03:30:00Z"); // 04:30 in Stockholm

describe("getLatestFetchRun", () => {
  it("returns null when nothing has been fetched yet", async () => {
    expect(await getLatestFetchRun(db, now)).toBeNull();
  });

  it("returns the latest run, with Stockholm time and source names", async () => {
    await db.insert(fetchRuns).values({
      startedAt: new Date("2026-12-28T03:00:00Z"),
      finishedAt: new Date("2026-12-28T03:00:01Z"),
      status: "succeeded",
      inserted: 279,
      updated: 0,
      deleted: 0,
    });
    await db.insert(fetchRuns).values({
      startedAt: new Date("2026-12-29T03:00:00Z"),
      finishedAt: new Date("2026-12-29T03:00:01Z"),
      status: "partial",
      inserted: 2,
      updated: 277,
      deleted: 3,
      error: "Tickster: HTTP 503",
      sources: [
        {
          id: "visit-stockholm",
          status: "succeeded",
          inserted: 2,
          updated: 277,
        },
        { id: "tickster", status: "failed", error: "Tickster: HTTP 503" },
      ],
    });

    expect(await getLatestFetchRun(db, now)).toEqual({
      startedAtText: "29 dec. 2026 04:00",
      status: "partial",
      inserted: 2,
      updated: 277,
      deleted: 3,
      error: "Tickster: HTTP 503",
      sources: [
        {
          id: "visit-stockholm",
          name: "Visit Stockholm",
          status: "succeeded",
          inserted: 2,
          updated: 277,
        },
        // A source that is no longer in the registry keeps its id as name.
        {
          id: "tickster",
          name: "tickster",
          status: "failed",
          error: "Tickster: HTTP 503",
        },
      ],
    });
  });

  it("shows a run that has been running for more than 10 minutes as interrupted", async () => {
    await db.insert(fetchRuns).values({
      startedAt: new Date("2026-12-29T03:19:00Z"), // 11 minutes before now
      status: "running",
    });

    expect(await getLatestFetchRun(db, now)).toMatchObject({
      status: "interrupted",
    });
  });

  it("shows a run that started a moment ago as running", async () => {
    await db.insert(fetchRuns).values({
      startedAt: new Date("2026-12-29T03:29:30Z"),
      status: "running",
    });

    expect(await getLatestFetchRun(db, now)).toMatchObject({
      status: "running",
      sources: [],
    });
  });
});
