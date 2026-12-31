// @vitest-environment node
import { inject } from "vitest";
import { GET } from "./route";
import { SOURCES } from "@/lib/sources/registry";

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
    for (const key of [
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
      "ALLOWED_EMAILS",
      "ANTHROPIC_API_KEY",
    ]) {
      vi.stubEnv(key, undefined);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers 200 with status ok, the running version and a working database", async () => {
    vi.stubEnv("APP_VERSION", "abc1234");

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ok",
      version: "abc1234",
      database: "ok",
      sources: {
        "visit-stockholm": "enabled",
        fasching: "enabled",
        folkoperan: "enabled",
        dramaten: "enabled",
        liljevalchs: "enabled",
        gunnebo: "enabled",
        "united-stage": "enabled",
        "moderna-museet": "enabled",
        "bonniers-konsthall": "enabled",
        fotografiska: "enabled",
        millesgarden: "enabled",
        "kulturhuset-ytterjarna": "enabled",
        "kulturhuset-stadsteatern": "enabled",
        "stockholm-live": "enabled",
        pustervik: "enabled",
        "goteborgs-symfoniker": "enabled",
        "got-event": "enabled",
        "visit-kungsbacka": "enabled",
        "malmo-live": "enabled",
        dalhalla: "enabled",
        "unity-arena": "enabled",
        "oslo-spektrum": "enabled",
        ukk: "enabled",
        "vasteras-konserthus": "enabled",
        "helsingborgs-konserthus": "enabled",
        "royal-arena": "enabled",
      },
      signIn:
        "disabled: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BETTER_AUTH_SECRET, BETTER_AUTH_URL, ALLOWED_EMAILS missing",
      languageModel: "disabled: ANTHROPIC_API_KEY missing",
    });
  });

  it("says when the language model is on, without showing its key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-secret-key");

    const body = await (await GET()).text();

    expect(JSON.parse(body)).toMatchObject({ languageModel: "enabled" });
    expect(body).not.toContain("sk-ant-secret-key");
  });

  it("says when sign-in is on, without showing its settings", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
    vi.stubEnv("BETTER_AUTH_SECRET", "s".repeat(32));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("ALLOWED_EMAILS", "anna@example.com");

    const body = await (await GET()).text();

    expect(JSON.parse(body)).toMatchObject({ signIn: "enabled" });
    expect(body).not.toMatch(/client-secret|anna@example\.com|sss/);
  });

  it("reports version dev when no version is set", async () => {
    vi.stubEnv("APP_VERSION", undefined);

    expect(await (await GET()).json()).toMatchObject({ version: "dev" });
  });

  it("answers 503 when the database cannot be reached", async () => {
    // Nothing listens on port 1.
    vi.stubEnv("DATABASE_URL", "postgres://nobody:nothing@127.0.0.1:1/none");

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      status: "error",
      database: "unreachable",
    });
  });

  it("says which sources are switched off and why, and still answers 200", async () => {
    vi.stubEnv("DISABLED_SOURCES", "visit-stockholm");

    const response = await GET();

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.status).toBe("ok");
    // Every source in the registry, so a new one cannot be forgotten here.
    expect(body.sources).toEqual(
      Object.fromEntries(
        SOURCES.map(({ id }) => [
          id,
          id === "visit-stockholm"
            ? "disabled: in DISABLED_SOURCES"
            : "enabled",
        ]),
      ),
    );
  });

  it("answers 503 and names the problem when a required setting is missing", async () => {
    vi.stubEnv("DATABASE_URL", undefined);

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      status: "error",
      config: expect.stringMatching(/DATABASE_URL is missing/),
    });
  });
});
