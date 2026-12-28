import type { Config } from "@/lib/config";
import type { CulturalEvent } from "@/lib/events/types";
import { fetchAllEvents } from "./visit-stockholm/fetch";

/**
 * A place events are fetched from. What a source is (URL, queries, parsing)
 * lives in code; its secrets come from the environment.
 */
export interface Source {
  /** Stable id, stored with each event and used in DISABLED_SOURCES. */
  id: string;
  name: string;
  /** Environment variables the source needs, e.g. an API key. */
  requiredSettings: string[];
  fetchEvents: (settings: Record<string, string>) => Promise<CulturalEvent[]>;
}

/** Every source the app knows. Add new ones here. */
export const SOURCES: Source[] = [
  {
    id: "visit-stockholm",
    name: "Visit Stockholm",
    requiredSettings: [],
    fetchEvents: () => fetchAllEvents(),
  },
];

export type ResolvedSource =
  | {
      id: string;
      name: string;
      status: "enabled";
      fetchEvents: () => Promise<CulturalEvent[]>;
    }
  | { id: string; name: string; status: "disabled"; reason: string };

/**
 * Decides which sources run. A source is switched off, with the reason, when
 * it is named in DISABLED_SOURCES or one of its settings is missing.
 */
export function resolveSources(
  config: Config,
  env: Record<string, string | undefined> = process.env,
  sources: Source[] = SOURCES,
): ResolvedSource[] {
  return sources.map(({ id, name, requiredSettings, fetchEvents }) => {
    if (config.disabledSources.includes(id)) {
      return { id, name, status: "disabled", reason: "in DISABLED_SOURCES" };
    }
    const missing = requiredSettings.filter((setting) => !env[setting]);
    if (missing.length > 0) {
      return {
        id,
        name,
        status: "disabled",
        reason: `${missing.join(", ")} missing`,
      };
    }
    const settings = Object.fromEntries(
      requiredSettings.map((setting) => [setting, env[setting] as string]),
    );
    return {
      id,
      name,
      status: "enabled",
      fetchEvents: () => fetchEvents(settings),
    };
  });
}
