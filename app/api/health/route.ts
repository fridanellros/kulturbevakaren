import { sql } from "drizzle-orm";
import { type Config, loadConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { resolveSources } from "@/lib/sources/registry";

// Answer every request live, so a 200 means the server is really running.
export const dynamic = "force-dynamic";

/**
 * 200 when the core works: valid configuration and a reachable database.
 * Sources that are switched off, and sign-in and the language model when they
 * are off, are listed with
 * the reason but do not make the check fail. No setting's value is shown.
 */
export async function GET(): Promise<Response> {
  const version = process.env.APP_VERSION ?? "dev";

  let config: Config;
  try {
    config = loadConfig();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json(
      { status: "error", version, config: message },
      { status: 503 },
    );
  }

  const sources = Object.fromEntries(
    resolveSources(config).map((source) => [
      source.id,
      source.status === "enabled" ? "enabled" : `disabled: ${source.reason}`,
    ]),
  );

  const signIn = config.signIn.enabled
    ? "enabled"
    : `disabled: ${config.signIn.reason}`;

  const languageModel = config.languageModel.enabled
    ? "enabled"
    : `disabled: ${config.languageModel.reason}`;

  try {
    await getDb(config.databaseUrl).execute(sql`SELECT 1`);
    return Response.json({
      status: "ok",
      version,
      database: "ok",
      sources,
      signIn,
      languageModel,
    });
  } catch {
    return Response.json(
      {
        status: "error",
        version,
        database: "unreachable",
        sources,
        signIn,
        languageModel,
      },
      { status: 503 },
    );
  }
}
