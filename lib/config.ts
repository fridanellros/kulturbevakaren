import { z } from "zod";
import { parseEmails } from "./auth/allow-list";

/**
 * Every setting the app reads from the environment, checked in one place.
 *
 * - Required settings: without them the app refuses to start (migrate.ts runs
 *   first in the container), with an error that names what is wrong.
 * - Feature settings, such as a source's API key or the language model's:
 *   optional. When one is missing only that feature is switched off (see
 *   lib/sources/registry.ts).
 * - Security settings (sign-in) fail closed: if one is missing or wrong, the
 *   app still starts but nobody can sign in, and /api/health says why.
 *
 * Every key here must also be in .env.example and deploy/.env.example; a test checks it.
 */
const schema = z.object({
  DATABASE_URL: z
    .string({ error: "is missing" })
    .regex(/^postgres(ql)?:\/\//, { error: "must start with postgres://" }),
  /** Comma-separated source ids to switch off without a new release. */
  DISABLED_SOURCES: z.string().optional(),
  /** Google sign-in: the OAuth client from Google Cloud Console. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** Signs the session cookie. At least 32 random characters. */
  BETTER_AUTH_SECRET: z.string().optional(),
  /** The address the app is reached at, e.g. http://localhost:3000. */
  BETTER_AUTH_URL: z.string().optional(),
  /** Comma-separated email addresses that may sign in. */
  ALLOWED_EMAILS: z.string().optional(),
  /** Claude API key: the language model reads the free text (roadmap step 14). */
  ANTHROPIC_API_KEY: z.string().optional(),
});

const SIGN_IN_KEYS = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "ALLOWED_EMAILS",
] as const;

export type SignInConfig =
  | {
      enabled: true;
      googleClientId: string;
      googleClientSecret: string;
      secret: string;
      baseUrl: string;
      allowedEmails: string[];
    }
  | { enabled: false; reason: string };

export type LanguageModelConfig =
  { enabled: true; apiKey: string } | { enabled: false; reason: string };

export const CONFIG_KEYS = schema.keyof().options;

export interface Config {
  databaseUrl: string;
  disabledSources: string[];
  signIn: SignInConfig;
  languageModel: LanguageModelConfig;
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
    signIn: signInConfig(result.data),
    languageModel: languageModelConfig(result.data),
  };
}

/** Without a key the language model is off, and the app reads free text without it. */
function languageModelConfig(env: z.infer<typeof schema>): LanguageModelConfig {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  return apiKey
    ? { enabled: true, apiKey }
    : { enabled: false, reason: "ANTHROPIC_API_KEY missing" };
}

/** Reads the sign-in settings. Anything missing or wrong switches sign-in off. */
function signInConfig(env: z.infer<typeof schema>): SignInConfig {
  const allowedEmails = parseEmails(env.ALLOWED_EMAILS);
  const missing = SIGN_IN_KEYS.filter((key) =>
    key === "ALLOWED_EMAILS" ? allowedEmails.length === 0 : !env[key]?.trim(),
  );
  if (missing.length > 0) {
    return { enabled: false, reason: `${missing.join(", ")} missing` };
  }
  const secret = env.BETTER_AUTH_SECRET as string;
  if (secret.length < 32) {
    return {
      enabled: false,
      reason: "BETTER_AUTH_SECRET must be at least 32 characters",
    };
  }
  const baseUrl = (env.BETTER_AUTH_URL as string).trim();
  if (!/^https?:\/\//.test(baseUrl)) {
    return {
      enabled: false,
      reason: "BETTER_AUTH_URL must start with http:// or https://",
    };
  }
  return {
    enabled: true,
    googleClientId: (env.GOOGLE_CLIENT_ID as string).trim(),
    googleClientSecret: (env.GOOGLE_CLIENT_SECRET as string).trim(),
    secret,
    baseUrl,
    allowedEmails,
  };
}
