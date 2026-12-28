import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

// Answer every request live, so a 200 means the server is really running.
export const dynamic = "force-dynamic";

/** 200 only when the app and its database both work. */
export async function GET(): Promise<Response> {
  const version = process.env.APP_VERSION ?? "dev";
  try {
    await getDb().execute(sql`SELECT 1`);
    return Response.json({ status: "ok", version, database: "ok" });
  } catch {
    return Response.json(
      { status: "error", version, database: "unreachable" },
      { status: 503 },
    );
  }
}
