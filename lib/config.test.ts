// @vitest-environment node
import { readFileSync } from "node:fs";
import { CONFIG_KEYS, ConfigError, loadConfig } from "./config";

const valid = { DATABASE_URL: "postgres://user:secret@db:5432/app" };

describe("loadConfig", () => {
  it("reads the settings from the environment", () => {
    expect(
      loadConfig({ ...valid, DISABLED_SOURCES: " tickster, ticketmaster ," }),
    ).toEqual({
      databaseUrl: "postgres://user:secret@db:5432/app",
      disabledSources: ["tickster", "ticketmaster"],
    });
  });

  it("has no disabled sources when DISABLED_SOURCES is missing or empty", () => {
    expect(loadConfig(valid).disabledSources).toEqual([]);
    expect(
      loadConfig({ ...valid, DISABLED_SOURCES: "" }).disabledSources,
    ).toEqual([]);
  });

  it("refuses to start without a required setting, and names it", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it("refuses a DATABASE_URL that is not a Postgres address, without showing it", () => {
    const run = () =>
      loadConfig({ DATABASE_URL: "mysql://user:secret@db/app" });

    expect(run).toThrow(/DATABASE_URL/);
    expect(run).not.toThrow(/secret/);
  });
});

describe.each([".env.example", "deploy/.env.example"])("%s", (file) => {
  it("documents every setting the app reads", () => {
    const documented = readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.match(/^#?\s*([A-Z][A-Z0-9_]*)=/)?.[1])
      .filter(Boolean);

    expect(documented).toEqual(expect.arrayContaining([...CONFIG_KEYS]));
  });
});
