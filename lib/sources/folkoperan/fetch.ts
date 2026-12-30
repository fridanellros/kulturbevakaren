import { z } from "zod";
import { type SearchCriteria, wantedTypes } from "@/lib/events/criteria";
import { stockholmDateTime } from "@/lib/events/dates";
import { mergePerformances } from "@/lib/events/productions";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import { decodeHtml, htmlToText } from "../html";
import { type Fetch, getJson, getText, type HttpOptions } from "../http";

const SITE = "https://folkoperan.se";
/** Lists every upcoming performance on one page. */
const LISTING_URL = `${SITE}/kop-biljetter/`;
/**
 * Productions and single shows (newest 100 each), for links to their own
 * pages and their text, which is read for the one-liner and never stored.
 */
const PAGE_LISTS = [
  `${SITE}/wp-json/wp/v2/fo_production?per_page=100&_fields=title,link,content`,
  `${SITE}/wp-json/wp/v2/fo_production_show?per_page=100&_fields=title,link,content`,
];

const MONTHS = [
  "januari",
  "februari",
  "mars",
  "april",
  "maj",
  "juni",
  "juli",
  "augusti",
  "september",
  "oktober",
  "november",
  "december",
];

const pagesSchema = z.array(
  z.object({
    title: z.object({ rendered: z.string() }),
    link: z.string(),
    content: z.object({ rendered: z.string() }).nullish(),
  }),
);

const text = (html: string | undefined) =>
  decodeHtml((html ?? "").replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

/** "Sommarnattens leende PREMIÄR" is a performance of "Sommarnattens leende". */
const production = (title: string) =>
  title.replace(/\s*[–-]?\s*premiär\s*$/i, "").trim();

const key = (title: string) => title.toLocaleLowerCase("sv");

/** "torsdag 28 januari 2027" and "18:00" → ISO with offset, or null. */
function performanceTime(date: string, time: string): string | null {
  const match = /(\d{1,2}) ([a-zåäö]+) (\d{4})/i.exec(date);
  if (!match) return null;
  const [, day = "", monthName = "", year] = match;
  const month = MONTHS.indexOf(monthName.toLocaleLowerCase("sv")) + 1;
  if (month === 0) return null;
  const pad = (n: number | string) => String(n).padStart(2, "0");
  return stockholmDateTime(
    `${year}-${pad(month)}-${pad(day)} ${time.replace(".", ":")}`,
  );
}

/**
 * Fetches the productions of Folkoperan: the performance list on its ticket
 * page, merged into one entry per production, with links to each production's
 * page from its WordPress API. Facts only; the production's text is passed on
 * as `sourceText`, for the one-liner. Foajé shows are concerts; the rest
 * is opera.
 */
export async function fetchFolkoperanEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  options: Omit<HttpOptions, "fetchFn"> = {},
): Promise<CulturalEvent[]> {
  const wanted = wantedTypes(criteria);
  if (
    criteria.follows.length === 0 &&
    !wanted.includes("opera") &&
    !wanted.includes("concert")
  ) {
    return [];
  }

  const http = { ...options, fetchFn };
  const listing = await getText("Folkoperan", LISTING_URL, http);
  const links = new Map<string, { link: string; text: string }>();
  for (const url of PAGE_LISTS) {
    const pages = pagesSchema.safeParse(await getJson("Folkoperan", url, http));
    if (!pages.success) {
      throw new Error(`Folkoperan: unexpected answer from ${url}`);
    }
    // Productions are read first: their page wins over a single show's.
    for (const page of pages.data) {
      const title = key(text(page.title.rendered));
      if (!links.has(title))
        links.set(title, {
          link: page.link,
          text: htmlToText(page.content?.rendered ?? ""),
        });
    }
  }

  const rows = [
    ...listing.matchAll(/<li class="c-event-list__item"[\s\S]*?<\/li>/g),
  ].map(([row]) => ({
    title: production(text(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(row)?.[1])),
    at: performanceTime(
      text(/<h4[^>]*>([\s\S]*?)<\/h4>/.exec(row)?.[1]),
      /u-small-text">\s*(\d{1,2}[:.]\d{2})/.exec(row)?.[1] ?? "",
    ),
  }));
  if (rows.length === 0) {
    throw new Error(`Folkoperan: found no performances on ${LISTING_URL}`);
  }

  const performances = rows.flatMap(({ title, at }): CulturalEvent[] =>
    title && at && at.slice(0, 10) >= criteria.from
      ? [
          {
            source: "folkoperan",
            externalId: `${title}/${at}`,
            title,
            description: "",
            venueName: "Folkoperan",
            city: "Stockholm",
            startDate: at.slice(0, 10),
            endDate: at.slice(0, 10),
            url: links.get(key(title))?.link ?? LISTING_URL,
            types: folkoperanTypes(title),
            performances: [at],
          },
        ]
      : [],
  );
  return mergePerformances(performances).map((event) => {
    const text = links.get(key(event.title))?.text;
    return text ? { ...event, sourceText: text } : event;
  });
}

/** Shows in the foyer ("Folkoperan Foajé: …") are concerts, the rest opera. */
export function folkoperanTypes(title: string): EventType[] {
  return /^folkoperan foaj[eé]/i.test(title) ? ["concert"] : ["opera"];
}
