import { z } from "zod";

/**
 * Every setting the app reads from the environment, checked in one place.
 *
 * - Required settings: without them the app refuses to start (migrate.ts runs
 *   first in the container), with an error that names what is wrong.
 * - Feature settings, such as a source's API key: optional. When one is
 *   missing only that feature is switched off (see lib/sources/registry.ts).
 * - Security settings (sign-in, step 11) must fail closed: missing means no access.
 *
 * Every key here must also be in .env.example and deploy/.env.example; a test checks it.
 */
const schema = z.object({
  DATABASE_URL: z
    .string({ error: "is missing" })
    .regex(/^postgres(ql)?:\/\//, { error: "must start with postgres://" }),
  /** Comma-separated source ids to switch off without a new release. */
  DISABLED_SOURCES: z.string().optional(),
});

export const CONFIG_KEYS = schema.keyof().options;

export interface Config {
  databaseUrl: string;
  disabledSources: string[];
}

export class ConfigError extends Error {
  override name = "ConfigError";
}

export function loadConfig(
  env: Record<string, string | undefined> = process.env,
): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join(".")} ${issue.message}`,
    );
    throw new ConfigError(
      `Invalid configuration: ${problems.join("; ")}. See .env.example.`,
    );
  }

  return {
    databaseUrl: result.data.DATABASE_URL,
    disabledSources: (result.data.DISABLED_SOURCES ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  };
}
