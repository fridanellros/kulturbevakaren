import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import { decodeHtml } from "../html";
import { type Fetch, getText, type HttpOptions } from "../http";
import type { PageCache } from "../page-cache";
import { schemaOrgEvents, stockholmDay } from "../schema-org";

const SITE = "https://kulturhusetstadsteatern.se";
const NAME = "Kulturhuset Stadsteatern";

/** The kinds of event page, by the first part of their path. */
const KINDS: Record<string, EventType> = {
  teater: "theatre",
  "barn-ung": "theatre",
  konserter: "concert",
  bio: "film",
  utstallningar: "exhibition",
  cirkus: "circus",
  dans: "dance",
  standup: "stand-up",
};

/** How many pages are read in one run, at most: the rest wait for the next. */
const MAX_PAGES = 50;

/** What is kept of a page between runs: facts only, never its text. */
interface PageFacts {
  title: string;
  description: string;
  venueName: string;
  startDate: string;
  endDate: string;
  performances: string[];
}

/**
 * Fetches the events of Kulturhuset Stadsteatern, which has no API. Its
 * sitemap lists every page with its last change; each event page has a
 * schema.org Event in JSON-LD, and the first part of its path gives the kind
 * (`/teater/…`, `/bio/…`). The site has some 300 event pages, so the source
 * reads at most `maxPages` a run, the newest changes first, and keeps what it
 * read in `pages`: a page is read again only when the sitemap says it has
 * changed. Facts only; the page's description goes to the one-liner when the
 * page is read, and is never kept. Pages without dates (tours, series) are
 * skipped.
 */
export async function fetchKulturhusetStadsteaternEvents(
  criteria: SearchCriteria,
  pages: PageCache,
  fetchFn: Fetch = fetch,
  {
    pauseMs = 500,
    maxPages = MAX_PAGES,
    ...options
  }: Omit<HttpOptions, "fetchFn"> & {
    pauseMs?: number;
    maxPages?: number;
  } = {},
): Promise<CulturalEvent[]> {
  const wanted = wantedTypes(criteria);
  const kinds = Object.entries(KINDS)
    .filter(([, type]) => criteria.follows.length > 0 || wanted.includes(type))
    .map(([kind]) => kind);
  if (kinds.length === 0) return [];

  const http = { ...options, fetchFn };
  const sitemap = await getText(NAME, `${SITE}/sitemap.xml`, http);
  // Each entry's parts may come in any order.
  const listed = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)]
    .map(([, entry = ""]) => ({
      url: /<loc>([^<]+)<\/loc>/.exec(entry)?.[1]?.trim() ?? "",
      lastmod: /<lastmod>([^<]+)<\/lastmod>/.exec(entry)?.[1]?.trim() ?? "",
    }))
    .filter(
      ({ url, lastmod }) =>
        url.startsWith(SITE) && lastmod && Object.hasOwn(KINDS, kindOf(url)),
    );
  if (listed.length === 0) {
    throw new Error(`${NAME}: no event pages in the sitemap`);
  }
  // A page that has left the sitemap is gone from the site.
  await pages.keepOnly(listed.map(({ url }) => url));
  const ours = listed
    .filter(({ url }) => kinds.includes(kindOf(url)))
    .sort((a, b) => (a.lastmod < b.lastmod ? 1 : -1));

  const events: CulturalEvent[] = [];
  let read = 0;
  let failure: unknown = null;
  for (const { url, lastmod } of ours) {
    const cached = await pages.get(url);
    let facts = cached?.facts as PageFacts | null | undefined;
    let sourceText: string | undefined;
    // A page not read this run (past maxPages) keeps what was read earlier.
    if ((!cached || cached.lastmod !== lastmod) && read < maxPages) {
      if (read > 0) await new Promise((r) => setTimeout(r, pauseMs));
      read += 1;
      try {
        const page = readPage(await getText(NAME, url, http));
        facts = page?.facts ?? null;
        sourceText = page?.sourceText;
        await pages.set(url, lastmod, facts);
      } catch (error) {
        failure ??= error;
        continue;
      }
    }
    if (!facts || facts.endDate < criteria.from) continue;
    events.push({
      source: "kulturhuset-stadsteatern",
      externalId: new URL(url).pathname.slice(1),
      ...facts,
      city: "Stockholm",
      url,
      types: [KINDS[kindOf(url)] as EventType],
      ...(sourceText ? { sourceText } : {}),
    });
  }
  // One page that cannot be read waits for the next run; none at all fails.
  if (failure && events.length === 0) throw failure;
  return events;
}

/** The first part of a page's path: its kind. */
function kindOf(url: string): string {
  const parts = new URL(url).pathname.split("/").filter(Boolean);
  return parts.length === 2 ? (parts[0] ?? "") : "";
}

/** The facts of a page's event, and its text for the one-liner. */
function readPage(
  html: string,
): { facts: PageFacts; sourceText?: string } | null {
  const event = schemaOrgEvents(html)[0];
  if (!event) return null;
  const startDate = stockholmDay(event.startDate);
  const endDate = event.endDate ? stockholmDay(event.endDate) : startDate;
  if (!startDate || !endDate) return null;

  // "Cirkus, Sergels torg, Lilla scenen, plan E, kulturhuset stadsteatern,
  // Astromorph": the kind, the area and the stage are plain facts.
  const keywords = decodeHtml(keywordsOf(html));
  const description = withoutItems(keywords, [event.name, NAME]);
  const stage = event.locationName;
  const venueName = !stage
    ? NAME
    : /sergels torg/i.test(description)
      ? `${NAME}, ${stage}`
      : stage;
  return {
    facts: {
      title: event.name,
      description,
      venueName,
      startDate,
      endDate,
      performances:
        startDate === endDate && event.startDate.includes("T")
          ? [event.startDate]
          : [],
    },
    ...(event.description ? { sourceText: event.description } : {}),
  };
}

/** The JSON-LD event's keywords, which the general reader leaves out. */
function keywordsOf(html: string): string {
  const match = /"keywords"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(html);
  if (!match?.[1]) return "";
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return "";
  }
}

/**
 * A comma-separated list without the given items, wherever they are. An item
 * may itself hold commas (a title), so it is removed as a run of parts.
 */
function withoutItems(list: string, items: string[]): string {
  let parts = list
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  for (const item of items) {
    const run = item.split(",").map((part) => part.trim().toLowerCase());
    const at = parts.findIndex((_, i) =>
      run.every((part, j) => parts[i + j]?.toLowerCase() === part),
    );
    if (at >= 0)
      parts = [...parts.slice(0, at), ...parts.slice(at + run.length)];
  }
  return parts.join(", ");
}
