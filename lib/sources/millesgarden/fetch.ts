import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import { stockholmDateTime } from "@/lib/events/dates";
import type { CulturalEvent } from "@/lib/events/types";
import { decodeHtml } from "../html";
import { type Fetch, getText, type HttpOptions } from "../http";

const SITE = "https://www.millesgarden.se";
const NAME = "Millesgården";
const CURRENT = `${SITE}/utstallningar/aktuella-utstallningar-pa-millesgarden`;
const COMING = `${SITE}/utstallningar/kommande-utstallningar`;
const CALENDAR = `${SITE}/besoka-museet/kalendarium-och-evenemang`;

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
const MONTH = "([a-zåäö]+)\\.?";
const RANGE = new RegExp(
  `^(\\d{1,2}) ${MONTH}(?: (\\d{4}))? ?[-–—] ?(\\d{1,2}) ${MONTH} (\\d{4})$`,
  "i",
);
const MONTH_HEADING = new RegExp(`^${MONTH} (\\d{4})$`, "i");
const CALENDAR_DAY = new RegExp(
  `^(?:måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag) (\\d{1,2}) ${MONTH} kl\\.? (\\d{1,2})[:.](\\d{2})(?:\\s*[-–—]\\s*\\d{1,2}[:.]\\d{2})?$`,
  "i",
);
const SEPARATOR = /^_{5,}$/;

/**
 * Fetches exhibitions and the calendar (guided tours) of Millesgården on
 * Lidingö. The museum has no API: its pages are text written in its own CMS.
 * The source reads three pages as lines of text: the current and the coming
 * exhibitions (a title, then "12 september 2026 - 29 mars 2027"), and the
 * calendar (a month, then "Tisdag 8 december kl 13:00" and a title). The
 * same title in the calendar is one entry with each time. Everything is
 * counted as an exhibition: nothing is asked unless someone wants
 * exhibitions or follows someone. Facts only: an exhibition's first line of
 * text is passed on as `sourceText`, for the one-liner. Fragile if the
 * museum writes its pages differently; it then fails clearly when no current
 * exhibition is found.
 */
export async function fetchMillesgardenEvents(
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
  const get = (url: string) => getText(NAME, url, { ...options, fetchFn });

  const current = exhibitionsIn(pageLines(await get(CURRENT)), CURRENT);
  if (current.length === 0) {
    throw new Error(`${NAME}: no current exhibition found on ${CURRENT}`);
  }
  const coming = exhibitionsIn(pageLines(await get(COMING)), COMING);
  const calendar = calendarIn(pageLines(await get(CALENDAR)), criteria.from);

  return [
    ...[...current, ...coming].filter(
      (event) => event.endDate >= criteria.from,
    ),
    ...calendar,
  ];
}

/** A page's lines of text, as a browser shows them: no tags, entities or empty lines. */
export function pageLines(html: string): string[] {
  return decodeHtml(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
      // Line breaks in HTML are spaces; only block tags end a line.
      .replace(/\s+/g, " ")
      .replace(/<\/?(p|br|div|li|h[1-6]|tr|td|section)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function exhibitionsIn(lines: string[], url: string): CulturalEvent[] {
  const events: CulturalEvent[] = [];
  lines.forEach((line, i) => {
    const dates = parseSwedishRange(line);
    const titleLine = lines[i - 1];
    if (!dates || !titleLine) return;
    const above = lines[i - 2];
    // A title in capitals may have its name on the line below.
    const title =
      above && isCapitals(above) && !isCapitals(titleLine)
        ? `${sentenceCase(above)} – ${titleLine}`
        : capitalWords(titleLine);
    const next = lines[i + 1];
    // The next exhibition's title, which a range follows, is not a text.
    const startsNext = (offset: number) =>
      parseSwedishRange(lines[i + offset] ?? "") !== null;
    const text =
      next &&
      next.length >= 30 &&
      !SEPARATOR.test(next) &&
      !parseSwedishRange(next) &&
      !startsNext(2) &&
      !(isCapitals(next) && startsNext(3))
        ? next
        : undefined;
    events.push({
      ...facts(title, url),
      startDate: dates.start,
      endDate: dates.end,
      performances: [],
      ...(text ? { sourceText: text } : {}),
    });
  });
  return events;
}

function calendarIn(lines: string[], from: string): CulturalEvent[] {
  const byTitle = new Map<string, string[]>();
  let year: number | null = null;
  lines.forEach((line, i) => {
    const heading = MONTH_HEADING.exec(line);
    if (heading && monthOf(heading[1]) !== null) {
      year = Number(heading[2]);
      return;
    }
    const day = CALENDAR_DAY.exec(line);
    const title = lines[i + 1];
    if (
      !day ||
      year === null ||
      !title ||
      CALENDAR_DAY.test(title) ||
      MONTH_HEADING.test(title)
    )
      return;
    const month = monthOf(day[2]);
    if (month === null) return;
    const at = stockholmDateTime(
      `${year}-${pad(month + 1)}-${pad(Number(day[1]))} ${pad(Number(day[3]))}:${day[4]}`,
    );
    if (!at || at.slice(0, 10) < from) return;
    byTitle.set(title, [...(byTitle.get(title) ?? []), at]);
  });

  return [...byTitle].map(([title, times]) => {
    times.sort();
    return {
      ...facts(title, CALENDAR),
      startDate: (times[0] as string).slice(0, 10),
      endDate: (times.at(-1) as string).slice(0, 10),
      performances: times,
    };
  });
}

function facts(title: string, url: string) {
  return {
    source: "millesgarden",
    externalId: slugOf(title),
    title,
    description: "",
    venueName: NAME,
    city: "Lidingö",
    url,
    types: ["exhibition" as const],
  };
}

/**
 * "12 september 2026 - 29 mars 2027", "17 april - 19 september 2027" or
 * "16 nov 2027 – 16 jan 2028" as YYYY-MM-DD. Without its own year the start
 * is in the end's year, or the year before when it would come after the end.
 */
export function parseSwedishRange(
  text: string,
): { start: string; end: string } | null {
  const match = RANGE.exec(text.trim());
  if (!match) return null;
  const [, d1, m1, y1, d2, m2, y2] = match;
  const startMonth = monthOf(m1);
  const endMonth = monthOf(m2);
  if (startMonth === null || endMonth === null) return null;
  const end = `${y2}-${pad(endMonth + 1)}-${pad(Number(d2))}`;
  const startIn = (year: number) =>
    `${year}-${pad(startMonth + 1)}-${pad(Number(d1))}`;
  const start = y1
    ? startIn(Number(y1))
    : startIn(Number(y2)) <= end
      ? startIn(Number(y2))
      : startIn(Number(y2) - 1);
  return { start, end };
}

/** A month's index (0–11) from its Swedish name or its first three letters. */
function monthOf(name: string | undefined): number | null {
  const word = (name ?? "").toLowerCase();
  if (word.length < 3) return null;
  const index = MONTHS.findIndex((month) => month.startsWith(word));
  return index >= 0 && (word === MONTHS[index] || word.length === 3)
    ? index
    : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

const isCapitals = (text: string) =>
  /\p{L}/u.test(text) && text === text.toLocaleUpperCase("sv");

const sentenceCase = (text: string) => {
  const lower = text.toLocaleLowerCase("sv");
  return lower.charAt(0).toLocaleUpperCase("sv") + lower.slice(1);
};

/** Words written in capitals ("TORUN") as names ("Torun"). */
const capitalWords = (text: string) =>
  text.replace(/\p{Lu}{2,}/gu, (word) => sentenceCase(word));

/** "Liv i färg & form – Robert …" as "liv-i-farg-form-robert-…". */
function slugOf(title: string): string {
  return title
    .toLocaleLowerCase("sv")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
