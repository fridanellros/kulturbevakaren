// @vitest-environment node
import { readFileSync } from "node:fs";
import { CONFIG_KEYS, ConfigError, loadConfig } from "./config";

const valid = { DATABASE_URL: "postgres://user:secret@db:5432/app" };

const signIn = {
  GOOGLE_CLIENT_ID: "client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "client-secret",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  ALLOWED_EMAILS: " Anna@Example.com, bo@example.com ,",
};

describe("loadConfig", () => {
  it("reads the settings from the environment", () => {
    expect(
      loadConfig({ ...valid, DISABLED_SOURCES: " tickster, ticketmaster ," }),
    ).toEqual({
      databaseUrl: "postgres://user:secret@db:5432/app",
      disabledSources: ["tickster", "ticketmaster"],
      signIn: {
        enabled: false,
        reason:
          "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BETTER_AUTH_SECRET, BETTER_AUTH_URL, ALLOWED_EMAILS missing",
      },
      languageModel: { enabled: false, reason: "ANTHROPIC_API_KEY missing" },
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

describe("loadConfig: language model", () => {
  it("switches the language model on when there is a key", () => {
    expect(
      loadConfig({ ...valid, ANTHROPIC_API_KEY: " sk-ant-test-key " })
        .languageModel,
    ).toEqual({ enabled: true, apiKey: "sk-ant-test-key" });
  });

  it("keeps the app running but the language model off without a key, and says why", () => {
    for (const ANTHROPIC_API_KEY of [undefined, "", "  "])
      expect(loadConfig({ ...valid, ANTHROPIC_API_KEY }).languageModel).toEqual(
        { enabled: false, reason: "ANTHROPIC_API_KEY missing" },
      );
  });
});

describe("loadConfig: sign-in", () => {
  it("switches sign-in on when every setting is there, with the addresses in lower case", () => {
    expect(loadConfig({ ...valid, ...signIn }).signIn).toEqual({
      enabled: true,
      googleClientId: "client-id.apps.googleusercontent.com",
      googleClientSecret: "client-secret",
      secret: "a".repeat(32),
      baseUrl: "http://localhost:3000",
      allowedEmails: ["anna@example.com", "bo@example.com"],
    });
  });

  it("keeps the app running but sign-in off when a setting is missing, and says which", () => {
    expect(
      loadConfig({ ...valid, ...signIn, GOOGLE_CLIENT_SECRET: undefined })
        .signIn,
    ).toEqual({
      enabled: false,
      reason: "GOOGLE_CLIENT_SECRET missing",
    });
  });

  it("switches sign-in off when nobody is allowed", () => {
    expect(
      loadConfig({ ...valid, ...signIn, ALLOWED_EMAILS: " , " }).signIn,
    ).toEqual({ enabled: false, reason: "ALLOWED_EMAILS missing" });
  });

  it("switches sign-in off for a short secret, without showing it", () => {
    const config = loadConfig({
      ...valid,
      ...signIn,
      BETTER_AUTH_SECRET: "short-secret",
    });

    expect(config.signIn).toEqual({
      enabled: false,
      reason: "BETTER_AUTH_SECRET must be at least 32 characters",
    });
    expect(JSON.stringify(config)).not.toContain("short-secret");
  });

  it("switches sign-in off for a BETTER_AUTH_URL that is not an http address", () => {
    expect(
      loadConfig({ ...valid, ...signIn, BETTER_AUTH_URL: "localhost:3000" })
        .signIn,
    ).toEqual({
      enabled: false,
      reason: "BETTER_AUTH_URL must start with http:// or https://",
    });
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
