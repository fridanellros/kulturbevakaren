// @vitest-environment node
import { inject } from "vitest";
import { GET } from "./route";

const signInSettings = {
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "client-secret",
  BETTER_AUTH_SECRET: "s".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  ALLOWED_EMAILS: "anna@example.com",
};

describe("/api/auth/*", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("hands requests to Better Auth when sign-in is on", async () => {
    for (const [key, value] of Object.entries(signInSettings)) {
      vi.stubEnv(key, value);
    }

    const response = await GET(
      new Request("http://localhost:3000/api/auth/ok"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("answers 503 with the reason when sign-in is off", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", undefined);

    const response = await GET(
      new Request("http://localhost:3000/api/auth/ok"),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: expect.stringContaining("Sign-in is switched off"),
    });
  });
});
