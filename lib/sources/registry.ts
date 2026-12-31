import { venueSource } from "./venue";
import { VENUES } from "./venues";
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
import {
  type EventsCalendarSite,
  fetchEventsCalendar,
} from "./events-calendar";
import { fetchLiljevalchsEvents } from "./liljevalchs/fetch";
import { fetchMillesgardenEvents } from "./millesgarden/fetch";
import { fetchModernaMuseetEvents } from "./moderna-museet/fetch";
import { fetchUnitedStageEvents } from "./united-stage/fetch";
import { fetchAllEvents } from "./visit-stockholm/fetch";

/**
 * Gunnebo house and gardens in Mölndal: guided tours, garden events, courses
 * and concerts in The Events Calendar, with no reliable categories, so the
 * language model reads each one's types.
 */
const GUNNEBO: EventsCalendarSite = {
  id: "gunnebo",
  name: "Gunnebo slott och trädgårdar",
  site: "https://gunneboslott.se",
  city: "Mölndal",
  venueName: "Gunnebo",
  types: ["garden", "exhibition", "concert", "theatre"],
  typesFromText: true,
};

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
  /** Where all its events are ("stockholm"); a national source leaves it out and gives each event its own. */
  region?: string;
  requiredSettings: string[];
  /**
   * Whether the source can read only what is new or changed since a time. If
   * so, the job passes `since` when the same search was read recently.
   */
  readsChangesSince?: boolean;
  /**
   * A promoter or ticket seller listing others' venues: when a venue lists
   * the same night, the venue's own event is the one shown.
   */
  promoter?: boolean;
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
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchAllEvents(criteria),
  },
  {
    id: "fasching",
    name: "Fasching",
    region: "stockholm",
    requiredSettings: [],
    readsChangesSince: true,
    fetchEvents: (_settings, criteria, since) =>
      fetchFaschingEvents(criteria, fetch, { since }),
  },
  {
    id: "folkoperan",
    name: "Folkoperan",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchFolkoperanEvents(criteria),
  },
  {
    id: "dramaten",
    name: "Dramaten",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchDramatenEvents(criteria),
  },
  {
    id: "liljevalchs",
    name: "Liljevalchs",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchLiljevalchsEvents(criteria),
  },
  {
    id: "gunnebo",
    name: "Gunnebo slott och trädgårdar",
    // Mölndal is in Göteborgsregionen.
    region: "goteborg",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) =>
      fetchEventsCalendar(GUNNEBO, criteria),
  },
  {
    id: "united-stage",
    name: "United Stage",
    promoter: true,
    // A promoter: each event is in the region of its town.
    region: "sverige",
    requiredSettings: [],
    fetchEvents: (_settings, criteria, _since, context) =>
      fetchUnitedStageEvents(criteria, context),
  },
  {
    id: "moderna-museet",
    name: "Moderna Museet",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchModernaMuseetEvents(criteria),
  },
  {
    id: "bonniers-konsthall",
    name: "Bonniers Konsthall",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) =>
      fetchBonniersKonsthallEvents(criteria),
  },
  {
    id: "fotografiska",
    name: "Fotografiska",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchFotografiskaEvents(criteria),
  },
  {
    id: "millesgarden",
    name: "Millesgården",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) => fetchMillesgardenEvents(criteria),
  },
  {
    id: "kulturhuset-ytterjarna",
    name: "Kulturhuset i Ytterjärna",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria) =>
      fetchKulturhusetYtterjarnaEvents(criteria),
  },
  {
    id: "kulturhuset-stadsteatern",
    name: "Kulturhuset Stadsteatern",
    region: "stockholm",
    requiredSettings: [],
    fetchEvents: (_settings, criteria, _since, { pages }) =>
      fetchKulturhusetStadsteaternEvents(criteria, pages),
  },
  // Venues read by the general venue source, as settings.
  ...VENUES.map(({ venue, region }) => venueSource(venue, region)),
];

export type ResolvedSource =
  | {
      id: string;
      name: string;
      status: "enabled";
      readsChangesSince?: boolean;
      /** Where all its events are; a national source gives each its own. */
      region?: string;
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
      region: source.region,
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
