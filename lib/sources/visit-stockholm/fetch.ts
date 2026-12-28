import type { CulturalEvent, EventType } from "@/lib/events/types";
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

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface FetchOptions {
  /** How long to wait for each request. A whole run normally takes about a second. */
  timeoutMs?: number;
}

/** Fetches all cultural events from Visit Stockholm, one request at a time. */
export async function fetchAllEvents(
  fetchFn: Fetch = fetch,
  { timeoutMs = 15_000 }: FetchOptions = {},
): Promise<CulturalEvent[]> {
  const byId = new Map<string, CulturalEvent>();

  for (const { query, types } of QUERIES) {
    let page: number | null = 1;
    while (page !== null) {
      const url = `${BASE_URL}?${query}&page=${page}`;
      const response = await fetchWithTimeout(fetchFn, url, timeoutMs);
      if (!response.ok) {
        throw new Error(`Visit Stockholm: HTTP ${response.status} from ${url}`);
      }
      const { events, nextPage } = parseEventsPage(
        await response.json(),
        types,
      );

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

async function fetchWithTimeout(
  fetchFn: Fetch,
  url: string,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error(
        `Visit Stockholm: no answer within ${timeoutMs} ms from ${url}`,
      );
    }
    throw error;
  }
}
