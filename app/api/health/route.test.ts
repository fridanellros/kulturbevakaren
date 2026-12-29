// @vitest-environment node
import { inject } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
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
      },
    });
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
    expect(await response.json()).toMatchObject({
      status: "ok",
      sources: {
        "visit-stockholm": "disabled: in DISABLED_SOURCES",
        fasching: "enabled",
        folkoperan: "enabled",
        dramaten: "enabled",
      },
    });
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
