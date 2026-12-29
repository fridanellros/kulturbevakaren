import { type SearchCriteria, wantedTypes } from "@/lib/events/criteria";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import { type Fetch, getJson, type HttpOptions } from "../http";
import { parseEventsPage } from "./parse";

const BASE_URL = "https://api.visitstockholm.com/api/public-v1/events/";

/**
 * Each event lists every subcategory of its category, so the event itself
 * does not say whether it is theatre or dance. The query that found it does.
 * Circus has no category of its own in Visit Stockholm.
 */
const QUERIES: { query: string; types: EventType[] }[] = [
  { query: "subcategory=theatre", types: ["theatre"] },
  { query: "subcategory=dance", types: ["dance"] },
  { query: "subcategory=opera-musicals", types: ["opera", "musical"] },
  { query: "subcategory=film", types: ["film"] },
  { query: "subcategory=stand-up-spoken-word", types: ["stand-up"] },
  { query: "categories=exhibitions", types: ["exhibition"] },
  { query: "categories=music", types: ["concert"] },
];

/**
 * Fetches cultural events from Visit Stockholm, one request at a time. Only
 * the queries for wanted types are asked, unless names are followed: those
 * can turn up in any category.
 */
export async function fetchAllEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  options: Omit<HttpOptions, "fetchFn"> = {},
): Promise<CulturalEvent[]> {
  const byId = new Map<string, CulturalEvent>();

  const wanted = wantedTypes(criteria);
  const queries =
    criteria.follows.length > 0
      ? QUERIES
      : QUERIES.filter(({ types }) =>
          types.some((type) => wanted.includes(type)),
        );

  for (const { query, types } of queries) {
    let page: number | null = 1;
    while (page !== null) {
      const url = `${BASE_URL}?${query}&page=${page}`;
      const json = await getJson("Visit Stockholm", url, {
        ...options,
        fetchFn,
      });
      const { events, nextPage } = parseEventsPage(json, types);

      for (const event of events) {
        const known = byId.get(event.externalId);
        if (known) {
          known.types = [...new Set([...known.types, ...event.types])];
        } else {
          byId.set(event.externalId, event);
        }
      }
      page = nextPage;
    }
  }

  return [...byId.values()];
}
