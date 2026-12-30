import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import type { CulturalEvent } from "@/lib/events/types";
import { type Fetch, getJson, type HttpOptions } from "../http";
import { parsePosts } from "./parse";

const BASE_URL = "https://www.fasching.se/wp-json/wp/v2/posts";

/** Concerts are published at most about 10 months ahead; read 18 to be safe. */
const MONTHS_BACK = 18;

/** YYYY-MM-DD, `months` before `date`. */
function monthsBefore(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  return new Date(Date.UTC(year, month - 1 - months, day))
    .toISOString()
    .slice(0, 10);
}

/**
 * Fetches concerts from the jazz club Fasching through its WordPress API.
 * Fasching has no search by date, so it reads the posts published in the last
 * 18 months, newest first, and keeps those with performances from `from` on.
 * Everything there is a concert: nothing is asked unless someone wants
 * concerts or follows someone. With `since`, only posts changed after it are
 * read (WordPress counts a new post as changed).
 */
export async function fetchFaschingEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  {
    pageSize = 100,
    since = null,
    ...options
  }: Omit<HttpOptions, "fetchFn"> & {
    pageSize?: number;
    since?: Date | null;
  } = {},
): Promise<CulturalEvent[]> {
  if (
    criteria.follows.length === 0 &&
    !wantedTypes(criteria).includes("concert")
  ) {
    return [];
  }

  const after = monthsBefore(criteria.from, MONTHS_BACK);
  const changed = since ? `&modified_after=${since.toISOString()}` : "";
  const query = `lang=sv&per_page=${pageSize}&after=${after}T00:00:00&_fields=id,link,title,excerpt,content,meta.dates${changed}`;
  const events: CulturalEvent[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const json = await getJson(
      "Fasching",
      `${BASE_URL}?${query}&offset=${offset}`,
      {
        ...options,
        fetchFn,
      },
    );
    events.push(...parsePosts(json, criteria.from));
    if (!Array.isArray(json) || json.length < pageSize) break;
  }

  return events;
}
