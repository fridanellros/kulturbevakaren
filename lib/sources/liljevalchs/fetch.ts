import { z } from "zod";
import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import { stockholmDateTime, yearsBefore } from "@/lib/events/dates";
import type { CulturalEvent } from "@/lib/events/types";
import { decodeHtml, htmlToText } from "../html";
import { type Fetch, getJson, type HttpOptions } from "../http";

const API = "https://liljevalchs.se/wp-json/tribe/events/v1/events";

/** Exhibitions run for months: read those that started up to two years back. */
const YEARS_BACK = 2;

/** Calendar entries that are not events. */
const NOT_EVENTS = /^fri entré/i;

/** The parts of The Events Calendar's answer that we use. */
const pageSchema = z.object({
  events: z.array(
    z.object({
      url: z.string(),
      title: z.string(),
      // Read for the one-liner only, never stored.
      description: z.string().nullish(),
      all_day: z.boolean(),
      start_date: z.string(),
      end_date: z.string(),
      categories: z.array(z.object({ name: z.string() })).catch([]),
      // An empty list when the entry has no venue.
      venue: z.union([z.object({ venue: z.string() }), z.array(z.unknown())]),
    }),
  ),
  total_pages: z.number().int().catch(1),
});

type Entry = z.infer<typeof pageSchema>["events"][number];

/**
 * Fetches exhibitions, workshops and guided tours from the art gallery
 * Liljevalchs, through the WordPress plugin The Events Calendar, which has its
 * own API. Everything there is counted as an exhibition: nothing is asked
 * unless someone wants exhibitions or follows someone. Facts only: the
 * categories become the description; the entry's text is passed on as
 * `sourceText`, for the one-liner. Entries in English (under /en/) are left
 * out, and a repeated item (the same title) becomes one entry with each time.
 */
export async function fetchLiljevalchsEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  options: Omit<HttpOptions, "fetchFn"> = {},
): Promise<CulturalEvent[]> {
  if (
    criteria.follows.length === 0 &&
    !wantedTypes(criteria).includes("exhibition")
  ) {
    return [];
  }

  const startedAfter = yearsBefore(criteria.from, YEARS_BACK);
  const entries: Entry[] = [];
  for (let page = 1; ; page++) {
    const json = await getJson(
      "Liljevalchs",
      `${API}?per_page=50&start_date=${startedAfter}&ends_after=${criteria.from}&page=${page}`,
      { ...options, fetchFn },
    );
    const result = pageSchema.safeParse(json);
    if (!result.success) {
      throw new Error(
        `Liljevalchs: unexpected answer: ${result.error.message}`,
      );
    }
    entries.push(...result.data.events);
    if (page >= result.data.total_pages) break;
  }

  const byTitle = new Map<string, Entry[]>();
  for (const entry of entries) {
    const title = decodeHtml(entry.title).trim();
    if (new URL(entry.url).pathname.startsWith("/en/")) continue;
    if (NOT_EVENTS.test(title)) continue;
    if (entry.end_date.slice(0, 10) < criteria.from) continue;
    byTitle.set(title, [...(byTitle.get(title) ?? []), entry]);
  }

  return [...byTitle].map(([title, same]) => {
    same.sort((a, b) => a.start_date.localeCompare(b.start_date));
    const first = same[0] as Entry;
    // A repeat may have the text the first one lacks.
    const text = htmlToText(
      same.find((entry) => entry.description?.trim())?.description ?? "",
    );
    return {
      source: "liljevalchs",
      externalId: slugOf(first.url),
      title,
      description: first.categories
        .map((category) => decodeHtml(category.name))
        .join(", "),
      venueName:
        (Array.isArray(first.venue) ? "" : first.venue.venue.trim()) ||
        "Liljevalchs",
      city: "Stockholm",
      startDate: first.start_date.slice(0, 10),
      endDate: same
        .map((entry) => entry.end_date.slice(0, 10))
        .reduce((a, b) => (a > b ? a : b)),
      url: first.url,
      types: ["exhibition"],
      performances: same
        .filter((entry) => !entry.all_day)
        .map((entry) => stockholmDateTime(entry.start_date))
        .filter((at): at is string => at !== null),
      ...(text ? { sourceText: text } : {}),
    };
  });
}

/** The page's slug without the number WordPress adds to repeats ("-5"), not a year. */
function slugOf(url: string): string {
  const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? url;
  return slug.replace(/-\d{1,3}$/, "");
}
