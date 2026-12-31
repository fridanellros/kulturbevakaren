import { mergePerformances } from "@/lib/events/productions";
import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import { stockholmDateTime, stockholmToday } from "@/lib/events/dates";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import type { Source, SourceContext } from "./registry";
import { decodeHtml, htmlToText } from "./html";
import { type Fetch, getJson, getText, type HttpOptions } from "./http";
import { schemaOrgEvents } from "./schema-org";
import { isTicketSeller } from "./tickets";
import { writtenDates } from "./written-dates";

/**
 * A venue read by the general venue source: settings instead of code. Its
 * event pages are found in lists (by a link pattern) or a WordPress type, and
 * each page is read for its schema.org events, else for the dates written
 * under its heading.
 */
export interface Venue {
  /** The source's id, stored with each event. */
  id: string;
  name: string;
  city: string;
  /** The stage, when it is not the venue's name. */
  venueName?: string;
  /** The site's origin, https://… without a slash at the end. */
  site: string;
  links:
    | {
        /** Paths of the pages that link to the events. */
        lists: string[];
        /** What a link to an event's page looks like (a path or a full URL). */
        pattern: RegExp;
      }
    | {
        /** A WordPress type whose items are the events ("konsert"). */
        wordpress: string;
      }
    | {
        /** The sitemap's path: a sitemap, or an index of them (also gzipped). */
        sitemap: string;
        /** What an event page's path looks like. */
        pattern: RegExp;
      };
  /** The types of everything it has, unless a kind of link says otherwise. */
  types: EventType[];
  /**
   * The venue cannot tell the types (a city calendar): `types` is a broad
   * guess, and the language model reads them from the text.
   */
  typesFromText?: boolean;
  /**
   * The venue has a page per show of the same production (UKK's
   * "djungelboken-the-musical-2"): pages with the same title become one entry.
   */
  oneEntryPerTitle?: boolean;
  /** Types by link: the first kind whose pattern the page's link matches. */
  kinds?: { pattern: RegExp; types: EventType[] }[];
  /** Titles or links to leave out (sport, conferences). */
  skip?: RegExp;
  /** At most this many event pages, in the order listed (300). */
  maxPages?: number;
  /**
   * At most this many pages read anew a run (40): a large site's first read
   * spreads over a few runs; unchanged WordPress pages come from the cache.
   */
  maxReads?: number;
  /** How many characters of text under the title to look for dates in (600). */
  datesWithin?: number;
  /**
   * The word after which a page writes its own date ("Information"), when
   * its intro names other days too ("Den 14 & 15 juli" on each night's page).
   */
  datesAfter?: string;
}

/**
 * How pages are read: stored with each cached page, so a change in reading
 * reads every page once more instead of keeping what an older reader found.
 */
const READER = "2";
const stamp = (lastmod: string) => `${lastmod} (reader ${READER})`;

/** What is kept of a page between runs: facts only, never the venue's text. */
interface PageFacts {
  title: string;
  /** Days (YYYY-MM-DD) or date-times with offset. */
  starts: string[];
  end: string | null;
  ticketUrl: string | null;
}

interface Link {
  url: string;
  /** When the page last changed, if the site says; then it is cached. */
  lastmod: string | null;
}

/**
 * Fetches a venue's events: its lists or WordPress type for links, then each
 * page, one at a time with a pause. A page the site says is unchanged is not
 * read again (its facts are in the page cache); the venue's text then goes to
 * no one-liner. One entry per page, with its performances. Fails clearly when
 * nothing is listed or no page has dates: the site has probably changed.
 */
export async function fetchVenueEvents(
  venue: Venue,
  criteria: SearchCriteria,
  context: SourceContext,
  fetchFn: Fetch = fetch,
  {
    pauseMs = 500,
    today = stockholmToday(new Date()),
    ...options
  }: Omit<HttpOptions, "fetchFn"> & { pauseMs?: number; today?: string } = {},
): Promise<CulturalEvent[]> {
  const wanted = wantedTypes(criteria);
  const allTypes = [
    ...venue.types,
    ...(venue.kinds ?? []).flatMap((kind) => kind.types),
  ];
  if (
    criteria.follows.length === 0 &&
    !allTypes.some((type) => wanted.includes(type))
  ) {
    return [];
  }
  const http = { ...options, fetchFn };

  const links = (await findLinks(venue, http))
    .filter((link) => !venue.skip?.test(link.url))
    .slice(0, venue.maxPages ?? 300);
  if (links.length === 0) throw new Error(`${venue.name}: no events listed`);

  const events: CulturalEvent[] = [];
  let dated = 0;
  let reads = 0;
  for (const link of links) {
    const lastmod = link.lastmod ? stamp(link.lastmod) : null;
    const cached = lastmod ? await context.pages.get(link.url) : null;
    let facts: PageFacts;
    let text = "";
    if (cached && cached.lastmod === lastmod) {
      facts = cached.facts as PageFacts;
    } else {
      if (reads >= (venue.maxReads ?? 40)) continue;
      reads++;
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
      const page = readPage(
        await getText(venue.name, link.url, http),
        today,
        venue.datesWithin ?? 600,
        venue.datesAfter,
      );
      facts = page.facts;
      text = page.text;
      if (lastmod) await context.pages.set(link.url, lastmod, facts);
    }
    if (facts.starts.length === 0) continue;
    dated++;
    const title = titleOf(facts.title, venue.name);
    if (!title || CANCELLED.test(title) || venue.skip?.test(title)) continue;

    const days = facts.starts.map((start) => start.slice(0, 10)).sort();
    const start = days[0] as string;
    const end = [facts.end ?? "", days.at(-1) as string].sort().at(-1)!;
    if (end < criteria.from) continue;
    events.push({
      source: venue.id,
      externalId: new URL(link.url).pathname.replace(/^\/|\/$/g, ""),
      title,
      description: "",
      venueName: venue.venueName ?? venue.name,
      city: venue.city,
      startDate: start,
      endDate: end,
      url: link.url,
      ticketUrl: facts.ticketUrl,
      types:
        venue.kinds?.find((kind) => kind.pattern.test(link.url))?.types ??
        venue.types,
      performances: facts.starts.filter((s) => s.includes("T")).sort(),
      ...(venue.typesFromText ? { typesFromText: true } : {}),
      ...(text ? { sourceText: text } : {}),
    });
  }
  if (dated === 0) throw new Error(`${venue.name}: no dates on any page`);
  if (links.some((link) => link.lastmod))
    await context.pages.keepOnly(links.map((link) => link.url));
  return venue.oneEntryPerTitle ? mergePerformances(events) : events;
}

async function findLinks(venue: Venue, http: HttpOptions): Promise<Link[]> {
  const found: Link[] = [];
  const add = (href: string, lastmod: string | null) => {
    const url = new URL(decodeHtml(href), venue.site);
    if (url.origin !== new URL(venue.site).origin) return;
    url.hash = "";
    url.search = "";
    const clean = url.href.replace(/\/$/, "");
    if (!found.some((link) => link.url === clean))
      found.push({ url: clean, lastmod });
  };

  if ("wordpress" in venue.links) {
    for (let page = 1; page <= 10; page++) {
      const items = await getJson(
        venue.name,
        `${venue.site}/wp-json/wp/v2/${venue.links.wordpress}?per_page=100&page=${page}&_fields=link,modified`,
        http,
      );
      if (!Array.isArray(items))
        throw new Error(`${venue.name}: unexpected list`);
      for (const item of items as { link?: unknown; modified?: unknown }[])
        if (typeof item.link === "string")
          add(
            item.link,
            typeof item.modified === "string" ? item.modified : null,
          );
      if (items.length < 100) break;
    }
    return found;
  }

  if ("sitemap" in venue.links) {
    const { pattern } = venue.links;
    const read = async (path: string, depth: number): Promise<void> => {
      const xml = await getText(
        venue.name,
        new URL(path, venue.site).href,
        http,
      );
      // An index of sitemaps: read each (one level deep).
      const children = [
        ...xml.matchAll(/<sitemap>[\s\S]*?<loc>([^<]+)<\/loc>/g),
      ];
      if (children.length > 0 && depth === 0) {
        for (const [, loc] of children) if (loc) await read(loc.trim(), 1);
        return;
      }
      for (const [entry] of xml.matchAll(/<url>[\s\S]*?<\/url>/g)) {
        const loc = /<loc>([^<]+)<\/loc>/.exec(entry)?.[1]?.trim();
        const lastmod = /<lastmod>([^<]+)<\/lastmod>/.exec(entry)?.[1]?.trim();
        if (loc && pattern.test(new URL(loc, venue.site).pathname))
          add(loc, lastmod ?? null);
      }
    };
    await read(venue.links.sitemap, 0);
    return found;
  }

  const pattern = new RegExp(
    String.raw`href=["']((?:https?:\/\/[^"'/]+)?(?:${venue.links.pattern.source})\/?)["']`,
    "gi",
  );
  for (const list of venue.links.lists) {
    const html = await getText(venue.name, `${venue.site}${list}`, http);
    for (const [, href] of html.matchAll(pattern)) if (href) add(href, null);
  }
  return found;
}

/** A page's facts and the venue's text: its schema.org events, else its heading and the dates under it. */
function readPage(
  html: string,
  today: string,
  datesWithin: number,
  datesAfter?: string,
): { facts: PageFacts; text: string } {
  const ticketUrl =
    [...html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)]
      .map(([, href]) => decodeHtml(href ?? ""))
      .find(isTicketSeller) ?? null;
  const meta = (name: string) =>
    new RegExp(
      `<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']*)["']`,
      "i",
    ).exec(html)?.[1];

  const found = schemaOrgEvents(html);
  if (found.length > 0) {
    const starts = found
      .map((event) => inStockholm(event.startDate))
      .filter((start): start is string => start !== null);
    const ends = found
      .map((event) => (event.endDate ? inStockholm(event.endDate) : null))
      .filter((end): end is string => end !== null)
      .map((end) => end.slice(0, 10))
      .sort();
    return {
      facts: {
        title: found[0]!.name,
        starts: [...new Set(starts)],
        end: ends.at(-1) ?? null,
        ticketUrl,
      },
      text: found.find((event) => event.description)?.description ?? "",
    };
  }

  // The heading and what follows it; without one, the og:title (without
  // the site's name after "|") and the page's main part.
  const heading = /<h1[^>]*>([\s\S]*?)<\/h1>([\s\S]*)/i.exec(html);
  const main = /<main[^>]*>([\s\S]*)/i.exec(html)?.[1] ?? html;
  const title = heading
    ? htmlToText(heading[1] ?? "", 200)
    : decodeHtml(meta("og:title") ?? "")
        .split(/\s[|–]\s/)[0]!
        .trim();
  const after = (heading?.[2] ?? main).split(/<\/main>/i)[0] ?? "";
  return {
    facts: {
      title,
      starts: writtenDates(datesText(after, datesWithin, datesAfter), today),
      end: null,
      ticketUrl,
    },
    // The page's description, else its text under the heading: for the
    // one-liner only, never stored.
    text:
      decodeHtml(meta("og:description") ?? meta("description") ?? "") ||
      htmlToText(after, 1500),
  };
}

/** The text to read dates in: under the heading, or after the venue's marker. */
function datesText(html: string, within: number, marker?: string): string {
  if (!marker) return htmlToText(html, within);
  const text = htmlToText(html, Number.MAX_SAFE_INTEGER);
  const at = text.indexOf(marker);
  return at < 0 ? text.slice(0, within) : text.slice(at, at + within);
}

/**
 * A schema.org date or date-time as a day, or as a date-time with Stockholm's
 * offset. Midnight UTC is how some sites write a plain date.
 */
function inStockholm(value: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}T00:00(:00(\.0+)?)?Z$/.test(value))
    return value.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value))
    return stockholmDateTime(value);
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(time));
  return stockholmDateTime(local);
}

/** A registry entry for a venue read by the general venue source. */
/** "INSTÄLLT: …", "Avlyst", "Cancelled": not shown. */
const CANCELLED =
  /^(inställt|inställd|avlyst|aflyst|cancelled|canceled|peruttu)\b/i;

/** The title without the venue's name after it ("HSO - Mozart - Helsingborgs Konserthus"). */
function titleOf(title: string, venueName: string): string {
  const escaped = venueName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return title
    .replace(new RegExp(`\\s+[-|–—]\\s+${escaped}\\s*$`, "i"), "")
    .trim();
}

export function venueSource(venue: Venue, region: string): Source {
  return {
    id: venue.id,
    name: venue.name,
    region,
    requiredSettings: [],
    fetchEvents: (_settings, criteria, _since, context) =>
      fetchVenueEvents(venue, criteria, context),
  };
}
