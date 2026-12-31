import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import { stockholmDateTime } from "@/lib/events/dates";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import { decodeHtml } from "../html";
import { type Fetch, getText, type HttpOptions } from "../http";

const PAGE = "https://kulturhuset.nu/evenemang/";
const NAME = "Kulturhuset i Ytterjärna";

/** The site's event categories: their names, and the types they make. */
const CATEGORIES: Record<string, { name: string; types: EventType[] }> = {
  musik: { name: "Musik", types: ["concert"] },
  sang: { name: "Sång", types: ["concert"] },
  // 12:12: free lunch concerts with secret artists.
  "12-12": { name: "12:12", types: ["concert"] },
  overraskning: { name: "Överraskning", types: [] },
  nycirkus: { name: "Nycirkus", types: ["circus"] },
  dans: { name: "Dans", types: ["dance"] },
  eurytmi: { name: "Eurytmi", types: ["dance"] },
  teater: { name: "Teater", types: ["theatre"] },
  magi: { name: "Magi", types: [] },
};

/** What an event is when its categories say nothing: mostly concerts. */
const DEFAULT_TYPES: EventType[] = ["concert"];
/** In the app's own order (EVENT_TYPES). */
const OUR_TYPES: EventType[] = ["theatre", "circus", "dance", "concert"];

/**
 * Fetches the events of Kulturhuset i Ytterjärna (Järna, south of
 * Stockholm), from the list on its own site, kulturhuset.nu (WordPress, but
 * its events are not in the API). Each event is an `<article>` with a title,
 * a link, "torsdag 7/1 2027 kl 12:12" and its categories, which give the
 * types (mostly concerts; new circus, dance). A series with the same title
 * is one entry with each time. Facts only, and no one-liner: the list has no
 * text. Nothing is asked unless someone wants one of its types or follows
 * someone.
 */
export async function fetchKulturhusetYtterjarnaEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  options: Omit<HttpOptions, "fetchFn"> = {},
): Promise<CulturalEvent[]> {
  const wanted = wantedTypes(criteria);
  if (
    criteria.follows.length === 0 &&
    !OUR_TYPES.some((type) => wanted.includes(type))
  ) {
    return [];
  }

  const html = await getText(NAME, PAGE, { ...options, fetchFn });
  const listed = [
    ...html.matchAll(
      /<article\s[^>]*class="([^"]*\btype-event\b[^"]*)"[^>]*>([\s\S]*?)<\/article>/g,
    ),
  ];
  if (listed.length === 0) throw new Error(`${NAME}: no events listed`);

  const byTitle = new Map<
    string,
    { url: string; categories: string[]; times: string[] }
  >();
  for (const [, classes = "", body = ""] of listed) {
    // The heading's link: a thumbnail may be linked before it.
    const link =
      /<h[1-6][^>]*>\s*<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(body);
    const timeText = decodeHtml(
      /<time[^>]*>([\s\S]*?)<\/time>/.exec(body)?.[1] ?? "",
    );
    const when =
      /^\s*\S+\s+(\d{1,2})\/(\d{1,2})\s+(\d{4})\s+kl\s+(\d{1,2})[:.](\d{2})/.exec(
        timeText,
      );
    if (!link?.[1] || !link[2] || !when) continue;
    const [, day, month, year, hour, minute] = when;
    const at = stockholmDateTime(
      `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${minute}`,
    );
    const title = decodeHtml(link[2].replace(/<[^>]+>/g, ""))
      .replace(/\s+/g, " ")
      .trim();
    if (!title || !at || at.slice(0, 10) < criteria.from) continue;
    const categories = [...classes.matchAll(/event-category-([a-z0-9-]+)/g)]
      .map((match) => match[1] as string)
      .filter((slug) => Object.hasOwn(CATEGORIES, slug));
    const same = byTitle.get(title);
    if (same) same.times.push(at);
    else byTitle.set(title, { url: link[1], categories, times: [at] });
  }

  return [...byTitle].map(([title, { url, categories, times }]) => {
    times.sort();
    const known = categories.map((slug) => CATEGORIES[slug]);
    const types = OUR_TYPES.filter((type) =>
      known.some((category) => category?.types.includes(type)),
    );
    return {
      source: "kulturhuset-ytterjarna",
      externalId: slugOf(url),
      title,
      description: known
        .map((category) => category?.name)
        .filter((name) => name && name !== "Överraskning" && name !== "12:12")
        .join(", "),
      venueName: NAME,
      city: "Järna",
      startDate: (times[0] as string).slice(0, 10),
      endDate: (times.at(-1) as string).slice(0, 10),
      url,
      types: types.length > 0 ? types : DEFAULT_TYPES,
      performances: times,
    };
  });
}

const pad = (n: string | undefined) => (n ?? "").padStart(2, "0");

/** The page's slug without the number WordPress adds to repeats ("-22"). */
function slugOf(url: string): string {
  const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? url;
  return slug.replace(/-\d{1,3}$/, "");
}
