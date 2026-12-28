// @vitest-environment node
import { GET } from "./route";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers 200 with status ok and the running version", async () => {
    vi.stubEnv("APP_VERSION", "abc1234");

    const response = GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", version: "abc1234" });
  });

  it("reports version dev when no version is set", async () => {
    vi.stubEnv("APP_VERSION", undefined);

    expect(await GET().json()).toEqual({ status: "ok", version: "dev" });
  });
});
