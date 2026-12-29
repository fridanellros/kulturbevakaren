// @vitest-environment node
import { refresh } from "next/cache";
import { inject } from "vitest";
import { events } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { fetchEventsNow } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));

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
    vi.mocked(refresh).mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("runs the fetch job, refreshes the page and tells how it went", async () => {
    expect(await fetchEventsNow()).toEqual({ status: "succeeded" });

    expect(await db.select().from(events)).toHaveLength(1);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("answers with an error instead of throwing when something is wrong", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DATABASE_URL", undefined);

    expect(await fetchEventsNow()).toEqual({ status: "error" });
    expect(refresh).not.toHaveBeenCalled();
  });
});
