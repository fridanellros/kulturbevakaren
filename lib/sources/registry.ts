import type { Config } from "@/lib/config";
import type { SearchCriteria } from "@/lib/events/criteria";
import type { CulturalEvent } from "@/lib/events/types";
import { memoryPageCache, type PageCache } from "./page-cache";
import { fetchBonniersKonsthallEvents } from "./bonniers-konsthall/fetch";
import { fetchDramatenEvents } from "./dramaten/fetch";
import { fetchFaschingEvents } from "./fasching/fetch";
import { fetchFolkoperanEvents } from "./folkoperan/fetch";
import { fetchFotografiskaEvents } from "./fotografiska/fetch";
import { fetchKulturhusetStadsteaternEvents } from "./kulturhuset-stadsteatern/fetch";
import { fetchKulturhusetYtterjarnaEvents } from "./kulturhuset-ytterjarna/fetch";
import { fetchLiljevalchsEvents } from "./liljevalchs/fetch";
import { fetchMillesgardenEvents } from "./millesgarden/fetch";
import { fetchModernaMuseetEvents } from "./moderna-museet/fetch";
import { fetchAllEvents } from "./visit-stockholm/fetch";

/** What the job gives a source besides its search. */
export interface SourceContext {
  /** Where the source keeps what it read from each page between runs. */
  pages: PageCache;
}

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
  /**
   * Whether the source can read only what is new or changed since a time. If
   * so, the job passes `since` when the same search was read recently.
   */
  readsChangesSince?: boolean;
  /**
   * Fetches events for the criteria. A source narrows its own queries as far
   * as it can; the job filters whatever comes back, so it may return more.
   * `since` is null for a full read.
   */
  fetchEvents: (
    settings: Record<string, string>,
    criteria: SearchCriteria,
    since: Date | null,
    context: SourceContext,
  ) => Promise<CulturalEvent[]>;
}

/** Every source the app knows. Add new ones here. */
export const SOURCES: Source[] = [
  {
    id: "visit-stockholm",
    name: "Visit Stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchAllEvents(criteria),
  },
  {
    id: "fasching",
    name: "Fasching",
    requiredSettings: [],
    readsChangesSince: true,
    fetchEvents: (_settings, criteria, since) =>
      fetchFaschingEvents(criteria, fetch, { since }),
  },
  {
    id: "folkoperan",
    name: "Folkoperan",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchFolkoperanEvents(criteria),
  },
  {
    id: "dramaten",
    name: "Dramaten",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchDramatenEvents(criteria),
  },
  {
    id: "liljevalchs",
    name: "Liljevalchs",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchLiljevalchsEvents(criteria),
  },
  {
    id: "moderna-museet",
    name: "Moderna Museet",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchModernaMuseetEvents(criteria),
  },
  {
    id: "bonniers-konsthall",
    name: "Bonniers Konsthall",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) =>
      fetchBonniersKonsthallEvents(criteria),
  },
  {
    id: "fotografiska",
    name: "Fotografiska",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchFotografiskaEvents(criteria),
  },
  {
    id: "millesgarden",
    name: "Millesgården",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchMillesgardenEvents(criteria),
  },
  {
    id: "kulturhuset-ytterjarna",
    name: "Kulturhuset i Ytterjärna",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) =>
      fetchKulturhusetYtterjarnaEvents(criteria),
  },
  {
    id: "kulturhuset-stadsteatern",
    name: "Kulturhuset Stadsteatern",
    requiredSettings: [],
    fetchEvents: (_settings, criteria, _since, { pages }) =>
      fetchKulturhusetStadsteaternEvents(criteria, pages),
  },
];

export type ResolvedSource =
  | {
      id: string;
      name: string;
      status: "enabled";
      readsChangesSince?: boolean;
      /** Without a context, the source's page cache lasts one run. */
      fetchEvents: (
        criteria: SearchCriteria,
        since: Date | null,
        context?: SourceContext,
      ) => Promise<CulturalEvent[]>;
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
  return sources.map((source) => {
    const { id, name, requiredSettings, fetchEvents } = source;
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
      readsChangesSince: source.readsChangesSince ?? false,
      fetchEvents: (criteria, since, context) =>
        fetchEvents(
          settings,
          criteria,
          since,
          context ?? { pages: memoryPageCache() },
        ),
    };
  });
}
