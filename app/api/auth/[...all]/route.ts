import { toNextJsHandler } from "better-auth/next-js";
import { loadConfig } from "@/lib/config";
import { getAuth } from "@/lib/auth/session";

// Sign-in is per request: never render or cache this at build time.
export const dynamic = "force-dynamic";

/** Every address under /api/auth/ goes to Better Auth, when sign-in is on. */
function handle(method: "GET" | "POST") {
  return (request: Request): Promise<Response> | Response => {
    const auth = getAuth();
    if (!auth) {
      const config = loadConfig();
      const reason = config.signIn.enabled ? "" : config.signIn.reason;
      return Response.json(
        { error: `Sign-in is switched off: ${reason}` },
        { status: 503 },
      );
    }
    return toNextJsHandler(auth)[method](request);
  };
}

export const GET = handle("GET");
export const POST = handle("POST");
