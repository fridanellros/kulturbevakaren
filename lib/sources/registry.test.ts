// @vitest-environment node
import { readFileSync } from "node:fs";
import type { Config } from "@/lib/config";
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
const keyed: Source = {
  id: "keyed",
  name: "Keyed source",
  requiredSettings: ["KEYED_API_KEY"],
  fetchEvents: async (settings) => [
    makeEvent({ title: settings.KEYED_API_KEY }),
  ],
};

describe("resolveSources", () => {
  it("enables a source that has all its settings, and gives them to it", async () => {
    const [resolved] = resolveSources(config, { KEYED_API_KEY: "k-123" }, [
      keyed,
    ]);

    expect(resolved).toMatchObject({ id: "keyed", status: "enabled" });
    if (resolved?.status !== "enabled") throw new Error("expected enabled");
    expect((await resolved.fetchEvents())[0]?.title).toBe("k-123");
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
