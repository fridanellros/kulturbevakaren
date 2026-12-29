// @vitest-environment node
import { readFileSync } from "node:fs";
import type { Config } from "@/lib/config";
import type { SearchCriteria } from "@/lib/events/criteria";
import { makeEvent } from "@/test/factories";
import { resolveSources, SOURCES, type Source } from "./registry";

const config: Config = {
  databaseUrl: "postgres://db/app",
  disabledSources: [],
};

const open: Source = {
  id: "open",
  name: "Open source",
  requiredSettings: [],
  fetchEvents: async () => [makeEvent({ source: "open" })],
};
const criteria: SearchCriteria = {
  follows: ["Cirkus Cirkör"],
  interests: [],
  from: "2027-01-01",
};
const keyed: Source = {
  id: "keyed",
  name: "Keyed source",
  requiredSettings: ["KEYED_API_KEY"],
  fetchEvents: async (settings, criteria) => [
    makeEvent({
      title: settings.KEYED_API_KEY,
      description: criteria.follows.join(", "),
    }),
  ],
};

describe("resolveSources", () => {
  it("enables a source that has all its settings, and gives them and the criteria to it", async () => {
    const [resolved] = resolveSources(config, { KEYED_API_KEY: "k-123" }, [
      keyed,
    ]);

    expect(resolved).toMatchObject({ id: "keyed", status: "enabled" });
    if (resolved?.status !== "enabled") throw new Error("expected enabled");
    expect((await resolved.fetchEvents(criteria))[0]).toMatchObject({
      title: "k-123",
      description: "Cirkus Cirkör",
    });
  });

  it("switches off a source that is missing a setting, and says which", () => {
    expect(resolveSources(config, {}, [open, keyed])).toEqual([
      expect.objectContaining({ id: "open", status: "enabled" }),
      {
        id: "keyed",
        name: "Keyed source",
        status: "disabled",
        reason: "KEYED_API_KEY missing",
      },
    ]);
  });

  it("switches off a source named in DISABLED_SOURCES", () => {
    const resolved = resolveSources(
      { ...config, disabledSources: ["open"] },
      {},
      [open],
    );

    expect(resolved).toEqual([
      {
        id: "open",
        name: "Open source",
        status: "disabled",
        reason: "in DISABLED_SOURCES",
      },
    ]);
  });
});

describe("SOURCES", () => {
  it("has unique ids", () => {
    const ids = SOURCES.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each([".env.example", "deploy/.env.example"])(
    "documents every source setting in %s",
    (file) => {
      const text = readFileSync(file, "utf8");
      for (const setting of SOURCES.flatMap(
        (source) => source.requiredSettings,
      )) {
        expect(text).toMatch(new RegExp(`^#?\\s*${setting}=`, "m"));
      }
    },
  );
});
