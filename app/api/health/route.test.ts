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
});
