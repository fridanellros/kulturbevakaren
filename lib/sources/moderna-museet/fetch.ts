import { z } from "zod";
import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import { decodeHtml, htmlToText } from "../html";
import { type Fetch, getJson, type HttpOptions } from "../http";

const API = "https://www.modernamuseet.se/wp-json/wp/v2";
const NAME = "Moderna Museet";
const PAGE = 100;

/** Exhibitions run for months, some for years; program items are published a few months ahead. */
const EXHIBITIONS_YEARS_BACK = 3;
const PROGRAM_YEARS_BACK = 1;

/** Program items that are not events: free admission. */
const NOT_EVENTS = /^fri (entré|fredag)/i;

const text = z.object({ rendered: z.string() }).nullish();

const exhibitionsSchema = z.array(
  z.object({
    id: z.number().int(),
    link: z.string(),
    title: z.object({ rendered: z.string() }),
    acf: z
      .object({
        dates: z
          .object({
            start_date: z.string().nullish(),
            end_date: z.string().nullish(),
          })
          .nullish(),
      })
      // WordPress gives [] instead of an object when there are no fields.
      .or(z.array(z.unknown()))
      .nullish(),
    // Read for the one-liner only, never stored.
    excerpt: text,
    content: text,
  }),
);

const programSchema = z.array(
  z.object({
    id: z.number().int(),
    link: z.string(),
    title: z.object({ rendered: z.string() }),
    date_range: z.string().nullish(),
    moderna_calendar_filter: z.array(z.number().int()).catch([]),
    excerpt: text,
    content: text,
  }),
);

const filtersSchema = z.array(
  z.object({ id: z.number().int(), name: z.string() }),
);

/**
 * Fetches exhibitions and the program (talks, films, workshops …) of Moderna
 * Museet in Stockholm through its WordPress API. The site has every page in
 * Swedish and English, for Stockholm and Malmö: only Swedish pages for
 * Stockholm are kept. Exhibitions without dates of their own (pages within an
 * exhibition, such as audio guides) are left out; so is a program item with
 * the title of an exhibition (its guided tours), and free admission. Program items filtered as
 * film are films, everything else is counted as an exhibition: nothing is
 * asked unless someone wants either or follows someone. Facts only: the
 * program's filters become the description; the page's text is passed on as
 * `sourceText`, for the one-liner.
 */
export async function fetchModernaMuseetEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  options: Omit<HttpOptions, "fetchFn"> = {},
): Promise<CulturalEvent[]> {
  const wanted = wantedTypes(criteria);
  if (
    criteria.follows.length === 0 &&
    !wanted.includes("exhibition") &&
    !wanted.includes("film")
  ) {
    return [];
  }

  const get = async <T>(url: string, schema: z.ZodType<T>): Promise<T> => {
    const result = schema.safeParse(
      await getJson(NAME, url, { ...options, fetchFn }),
    );
    if (!result.success) {
      throw new Error(`${NAME}: unexpected answer: ${result.error.message}`);
    }
    return result.data;
  };
  /** Every page of a list, until a short one. */
  const all = async <T>(url: string, schema: z.ZodType<T[]>): Promise<T[]> => {
    const items: T[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await get(`${url}&offset=${offset}`, schema);
      items.push(...page);
      if (page.length < PAGE) return items;
    }
  };

  const filterNames = new Map(
    (
      await get(
        `${API}/moderna_calendar_filter?per_page=100&_fields=id,name`,
        filtersSchema,
      )
    ).map((filter) => [filter.id, decodeHtml(filter.name)]),
  );
  const exhibitions = await all(
    `${API}/exhibition?per_page=${PAGE}&after=${yearsBefore(criteria.from, EXHIBITIONS_YEARS_BACK)}T00:00:00&_fields=id,link,title,acf.dates,excerpt,content`,
    exhibitionsSchema,
  );
  const program = await all(
    `${API}/event?per_page=${PAGE}&after=${yearsBefore(criteria.from, PROGRAM_YEARS_BACK)}T00:00:00&_fields=id,link,title,date_range,moderna_calendar_filter,excerpt,content`,
    programSchema,
  );

  const events: CulturalEvent[] = [];
  for (const exhibition of exhibitions.filter(inStockholm)) {
    const dates = Array.isArray(exhibition.acf)
      ? undefined
      : exhibition.acf?.dates;
    const start = isoDate(dates?.start_date);
    const end = isoDate(dates?.end_date);
    if (!start || !end || end < criteria.from) continue;
    events.push(
      entry(`exhibition-${exhibition.id}`, exhibition, {
        description: "",
        start,
        end,
        types: ["exhibition"],
      }),
    );
  }

  const exhibitionTitles = new Set(events.map((event) => event.title));
  for (const item of program.filter(inStockholm)) {
    const dates = parseDateRange(item.date_range ?? "");
    if (!dates || dates.end < criteria.from) continue;
    if (exhibitionTitles.has(titleOf(item)) || NOT_EVENTS.test(titleOf(item)))
      continue;
    const names = item.moderna_calendar_filter
      .map((id) => filterNames.get(id))
      .filter((name): name is string => name !== undefined);
    events.push(
      entry(`program-${item.id}`, item, {
        description: names.join(", "),
        ...dates,
        types: names.includes("Film") ? ["film"] : ["exhibition"],
      }),
    );
  }
  return events;
}

type Page =
  | z.infer<typeof programSchema>[number]
  | z.infer<typeof exhibitionsSchema>[number];

function entry(
  externalId: string,
  page: Page,
  fields: {
    description: string;
    start: string;
    end: string;
    types: EventType[];
  },
): CulturalEvent {
  const sourceText = htmlToText(
    `${page.excerpt?.rendered ?? ""} ${page.content?.rendered ?? ""}`,
  );
  return {
    source: "moderna-museet",
    externalId,
    title: titleOf(page),
    description: fields.description,
    venueName: NAME,
    city: "Stockholm",
    startDate: fields.start,
    endDate: fields.end,
    url: page.link,
    types: fields.types,
    performances: [],
    ...(sourceText ? { sourceText } : {}),
  };
}

const titleOf = (page: Page) => decodeHtml(page.title.rendered).trim();

const inStockholm = (page: { link: string }) =>
  new URL(page.link).pathname.startsWith("/sv/stockholm/");

/** YYYYMMDD (the exhibitions' own fields) as YYYY-MM-DD. */
function isoDate(compact: string | null | undefined): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(compact ?? "");
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function yearsBefore(date: string, years: number): string {
  return `${Number(date.slice(0, 4)) - years}${date.slice(4)}`;
}

/**
 * The program's dates as the museum writes them: "26.1 2027",
 * "21.2–9.5 2027" or "18.11 2026–24.1 2027" (day.month, the year once at the
 * end or after each date).
 */
export function parseDateRange(
  text: string,
): { start: string; end: string } | null {
  const match =
    /^(\d{1,2})\.(\d{1,2})(?: (\d{4}))?(?:\s*[–-]\s*(\d{1,2})\.(\d{1,2}))? (\d{4})$/.exec(
      text.trim(),
    );
  if (!match) return null;
  const [, d1, m1, y1, d2, m2, y2] = match as unknown as string[];
  const day = (y: string, m: string, d: string) =>
    `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const end = day(y2 as string, m2 ?? (m1 as string), d2 ?? (d1 as string));
  return { start: day(y1 ?? (y2 as string), m1 as string, d1 as string), end };
}
