import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import { stockholmToday } from "@/lib/events/dates";
import type { CulturalEvent } from "@/lib/events/types";
import { decodeHtml } from "../html";
import { type Fetch, getText, type HttpOptions } from "../http";

const SITE = "https://bonnierskonsthall.se";
const NAME = "Bonniers Konsthall";

/** The calendar shows 12 a page; stop well before anything runs away. */
const MAX_PAGES = 10;

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "maj",
  "jun",
  "jul",
  "aug",
  "sep",
  "okt",
  "nov",
  "dec",
];
const WEEKDAYS = ["sön", "mån", "tis", "ons", "tor", "fre", "lör"];

interface Listed {
  postId: string;
  classes: string;
  url: string;
  title: string;
  /** The texts the list shows under the title: dates. */
  dates: string[];
}

/**
 * Fetches exhibitions and the calendar (guided tours, workshops, talks) of
 * Bonniers Konsthall from its pages. The site runs WordPress, but its API
 * gives no dates, so the source reads the lists that people see: the
 * exhibitions page (current and coming, "09 dec → 14 feb 2027") and the
 * calendar ("tor 07 jan", 12 a page). Everything is counted as an
 * exhibition: nothing is asked unless someone wants exhibitions or follows
 * someone. Facts only: the calendar's category becomes the description, and
 * the same title on several days becomes one entry. The lists have no text
 * for a one-liner.
 */
export async function fetchBonniersKonsthallEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  {
    today = stockholmToday(new Date()),
    ...options
  }: Omit<HttpOptions, "fetchFn"> & { today?: string } = {},
): Promise<CulturalEvent[]> {
  if (
    criteria.follows.length === 0 &&
    !wantedTypes(criteria).includes("exhibition")
  ) {
    return [];
  }
  const get = (url: string) => getText(NAME, url, { ...options, fetchFn });

  const exhibitionsPage = await get(`${SITE}/utstallningar/`);
  const exhibitions = listed(exhibitionsPage, "bonnier_exhibition");
  if (exhibitions.length === 0) {
    throw new Error(`${NAME}: no list of exhibitions on the page`);
  }

  const calendar: Listed[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const html = await get(
      page === 1
        ? `${SITE}/kalender/`
        : `${SITE}/kalender/?query-0-page=${page}`,
    );
    calendar.push(...listed(html, "calendar_event"));
    if (!html.includes(`query-0-page=${page + 1}`)) break;
  }

  const events: CulturalEvent[] = [];
  for (const exhibition of exhibitions) {
    const end = exhibition.dates[1] && listedDate(exhibition.dates[1], today);
    const start = exhibition.dates[0] && startBefore(exhibition.dates[0], end);
    if (!start || !end || end < criteria.from) continue;
    events.push({
      ...facts(exhibition),
      externalId: `exhibition-${exhibition.postId}`,
      description: "",
      startDate: start,
      endDate: end,
    });
  }

  const byTitle = new Map<string, { item: Listed; days: string[] }>();
  for (const item of calendar) {
    const day = item.dates[0] && listedDate(item.dates[0], today);
    if (!day) continue;
    const same = byTitle.get(item.title);
    if (same) same.days.push(day);
    else byTitle.set(item.title, { item, days: [day] });
  }
  for (const { item, days } of byTitle.values()) {
    days.sort();
    const end = days.at(-1) as string;
    if (end < criteria.from) continue;
    events.push({
      ...facts(item),
      externalId: slugOf(item.url),
      description: categoryOf(item.classes),
      startDate: days[0] as string,
      endDate: end,
    });
  }
  return events;
}

function facts(item: Listed) {
  return {
    source: "bonniers-konsthall",
    title: item.title,
    venueName: NAME,
    city: "Stockholm",
    url: item.url,
    types: ["exhibition" as const],
    performances: [],
  };
}

/** The items of one kind of post in a list page (WordPress's post template). */
function listed(html: string, kind: string): Listed[] {
  const items: Listed[] = [];
  const pattern =
    /<li[^>]*class="wp-block-post post-(\d+) ([^"]*)"[^>]*>([\s\S]*?)<\/li>/g;
  for (const [, postId, classes, body] of html.matchAll(pattern)) {
    if (!postId || !classes?.split(" ").includes(kind) || !body) continue;
    const url = /href="(https:\/\/bonnierskonsthall\.se\/[^"]+)"/.exec(body);
    const title = /<h2[^>]*>([\s\S]*?)<\/h2>/.exec(body);
    if (!url?.[1] || !title?.[1]) continue;
    items.push({
      postId,
      classes,
      url: url[1],
      title: textOf(title[1]),
      dates: [...body.matchAll(/wp-block-dc-blocks-simple-data">([^<]*)</g)]
        .map((match) => textOf(match[1] ?? ""))
        .filter(Boolean),
    });
  }
  return items;
}

const textOf = (html: string) =>
  decodeHtml(html.replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

/** Every "calendar_event_category-barn-och-familj" as "Barn och familj", joined. */
function categoryOf(classes: string): string {
  return [...classes.matchAll(/calendar_event_category-([a-z0-9-]+)/g)]
    .map(([, slug = ""]) => {
      const words = slug.replace(/-/g, " ");
      return words.charAt(0).toUpperCase() + words.slice(1);
    })
    .join(", ");
}

/** The page's slug without the number WordPress adds to repeats ("-65"), not a year. */
function slugOf(url: string): string {
  const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? url;
  return slug.replace(/-\d{1,3}$/, "");
}

/**
 * A date as the site lists it, "tor 07 jan" or "14 feb 2027", as YYYY-MM-DD.
 * Without a year, the year near `today` (YYYY-MM-DD) whose day has that
 * weekday; without a weekday either, the first such day from a month back.
 */
export function listedDate(text: string, today: string): string | null {
  const match =
    /^(?:([a-zåäö]{3})\.? )?(\d{1,2}) ([a-zåäö]{3})[a-zåäö]*\.?(?: (\d{4}))?$/i.exec(
      text.trim(),
    );
  if (!match) return null;
  const [, weekday, day, monthName, year] = match;
  const month = MONTHS.indexOf((monthName ?? "").toLowerCase());
  if (month < 0) return null;
  const at = (y: number) => {
    const date = new Date(Date.UTC(y, month, Number(day)));
    return date.getUTCMonth() === month ? date : null;
  };
  if (year) {
    const date = at(Number(year));
    return date ? iso(date) : null;
  }

  const thisYear = Number(today.slice(0, 4));
  const monthBack = iso(
    new Date(new Date(`${today}T00:00:00Z`).getTime() - 31 * 86_400_000),
  );
  const candidates = [thisYear - 1, thisYear, thisYear + 1, thisYear + 2]
    .map(at)
    .filter((date): date is Date => date !== null)
    .filter((date) => iso(date) >= monthBack);
  const wanted = weekday ? WEEKDAYS.indexOf(weekday.toLowerCase()) : -1;
  const found =
    wanted >= 0
      ? candidates.find((date) => date.getUTCDay() === wanted)
      : candidates[0];
  return found ? iso(found) : null;
}

/** An exhibition's start, listed without a year: the latest such day on or before its end. */
function startBefore(
  text: string,
  end: string | null | undefined,
): string | null {
  if (!end) return null;
  const sameYear = listedDate(`${text} ${end.slice(0, 4)}`, end);
  if (!sameYear) return null;
  return sameYear <= end
    ? sameYear
    : listedDate(`${text} ${Number(end.slice(0, 4)) - 1}`, end);
}

const iso = (date: Date) => date.toISOString().slice(0, 10);
