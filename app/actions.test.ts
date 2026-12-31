// @vitest-environment node
import { after } from "next/server";
import { inject } from "vitest";
import { getSignedInUser } from "@/lib/auth/session";
import { events, fetchRuns } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { fetchEventsNow } from "./actions";

vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSignedInUser: vi.fn() }));

// Never call a real source from a test.
vi.mock("@/lib/sources/registry", () => ({
  resolveSources: () => [
    {
      id: "fake",
      name: "Fake source",
      status: "enabled",
      // Something the default profile wants, so it is stored.
      fetchEvents: async () => [
        makeEvent({
          source: "fake",
          title: "Nils Landgren Funk Unit",
          types: ["concert"],
        }),
      ],
    },
  ],
  SOURCES: [],
}));

const db = setupTestDb();

describe("fetchEventsNow", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
    vi.mocked(after).mockClear();
    vi.mocked(getSignedInUser).mockResolvedValue({
      id: "u1",
      name: "Anna",
      email: "anna@example.com",
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers at once that the fetch has started, and runs it after the answer", async () => {
    expect(await fetchEventsNow()).toEqual({ status: "started" });
    expect(await db.select().from(events)).toEqual([]);

    // A run takes minutes, longer than a proxy waits: it runs after().
    expect(after).toHaveBeenCalledOnce();
    const fetchAfterwards = vi.mocked(after).mock
      .calls[0]?.[0] as () => Promise<void>;
    await fetchAfterwards();
    expect(await db.select().from(events)).toHaveLength(1);
  });

  it("says when a fetch is already going, and starts no other", async () => {
    await db
      .insert(fetchRuns)
      .values({ startedAt: new Date(), status: "running" });

    expect(await fetchEventsNow()).toEqual({ status: "skipped" });
    expect(after).not.toHaveBeenCalled();
  });

  it("refuses when nobody is signed in, and fetches nothing", async () => {
    vi.mocked(getSignedInUser).mockResolvedValue(null);

    expect(await fetchEventsNow()).toEqual({ status: "unauthorized" });
    expect(after).not.toHaveBeenCalled();
  });

  it("answers with an error instead of throwing when something is wrong", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DATABASE_URL", undefined);

    expect(await fetchEventsNow()).toEqual({ status: "error" });
    expect(after).not.toHaveBeenCalled();
  });
});
