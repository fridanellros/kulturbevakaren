import { z } from "zod";
import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import { stockholmDateTime } from "@/lib/events/dates";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import { regionOfCity } from "@/lib/regions";
import { type Fetch, getJson, getText, type HttpOptions } from "../http";
import type { SourceContext } from "../registry";
import { schemaOrgEvents, stockholmDay } from "../schema-org";

const SITE = "https://unitedstage.se";
const NAME = "United Stage";

/** At most this many changed pages are read in a run; the rest wait. */
const MAX_READS = 40;

/** The kinds of event the promoter has: nothing is read unless one is wanted. */
const TYPES: EventType[] = ["concert", "stand-up", "musical"];

const listSchema = z.array(
  z.object({ link: z.string(), modified: z.string() }),
);

/** One venue of a tour, as read from the page (facts only, kept between runs). */
interface Place {
  title: string;
  venueName: string;
  city: string;
  starts: string[];
  ticketUrl: string | null;
}

/**
 * Fetches the tours of the promoter United Stage (unitedstage.se), whose
 * artists play arenas, festivals and summer stages across the Nordics. The
 * WordPress type `event` lists a page per tour; each page has a schema.org
 * event per date, with its venue, town and ticket link. Each venue of a tour
 * becomes one entry, in the region of its town (`regionOfCity`): at home
 * every kind of match, elsewhere follows only. A page is read again only
 * when WordPress says it has changed. Facts only; the page itself is the
 * link, the ticket shop the ticket link.
 */
export async function fetchUnitedStageEvents(
  criteria: SearchCriteria,
  context: SourceContext,
  fetchFn: Fetch = fetch,
  {
    pauseMs = 500,
    ...options
  }: Omit<HttpOptions, "fetchFn"> & { pauseMs?: number } = {},
): Promise<CulturalEvent[]> {
  const wanted = wantedTypes(criteria);
  if (
    criteria.follows.length === 0 &&
    !TYPES.some((type) => wanted.includes(type))
  )
    return [];
  const http = { ...options, fetchFn };

  const listed: z.infer<typeof listSchema> = [];
  for (let page = 1; ; page++) {
    const json = await getJson(
      NAME,
      `${SITE}/wp-json/wp/v2/event?per_page=100&page=${page}&_fields=link,modified`,
      http,
    );
    const result = listSchema.safeParse(json);
    if (!result.success)
      throw new Error(`${NAME}: unexpected list: ${result.error.message}`);
    listed.push(...result.data);
    if (result.data.length < 100) break;
  }
  if (listed.length === 0) throw new Error(`${NAME}: no events listed`);

  const events: CulturalEvent[] = [];
  const seen = new Set<string>();
  let reads = 0;
  for (const { link, modified } of listed) {
    const cached = await context.pages.get(link);
    let places =
      cached?.lastmod === modified
        ? ((cached.facts as { places?: Place[] }).places ?? null)
        : null;
    if (!places) {
      if (reads >= MAX_READS) continue;
      if (reads > 0) await new Promise((r) => setTimeout(r, pauseMs));
      reads++;
      places = placesOf(await getText(NAME, link, http));
      await context.pages.set(link, modified, { places });
    }

    const slug = new URL(link).pathname.split("/").filter(Boolean).at(-1)!;
    for (const place of places) {
      const days = place.starts.map((start) => start.slice(0, 10)).sort();
      const start = days[0];
      const end = days.at(-1);
      if (!start || !end || end < criteria.from) continue;
      // The same date at the same venue on two pages (a presale page): once.
      const key = `${plain(place.venueName)}|${plain(place.city)}|${start}`;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push({
        source: "united-stage",
        externalId: `${slug}/${plain(place.city)}-${plain(place.venueName)}`,
        title: place.title,
        description: "",
        venueName: place.venueName,
        city: place.city,
        region: regionOfCity(place.city),
        startDate: start,
        endDate: end,
        url: link,
        ticketUrl: place.ticketUrl,
        types: typesOf(place.title),
        performances: place.starts.filter((s) => s.includes("T")).sort(),
      });
    }
  }
  if (listed.length > 0)
    await context.pages.keepOnly(listed.map(({ link }) => link));
  return events;
}

/** The page's dates, one place per venue and town. */
function placesOf(html: string): Place[] {
  const byPlace = new Map<string, Place>();
  for (const event of schemaOrgEvents(html)) {
    const city = cityName(event.locality ?? "");
    const venueName = event.locationName ?? "";
    const day = stockholmDay(event.startDate);
    if (!city || !venueName || !day) continue;
    const start = event.startDate.includes("T")
      ? (stockholmDateTime(event.startDate.slice(0, 16)) ?? day)
      : day;
    const key = `${venueName}|${city}`;
    const place = byPlace.get(key) ?? {
      title: titleOf(event.name),
      venueName,
      city,
      starts: [],
      ticketUrl: event.offerUrl ?? null,
    };
    if (!place.starts.includes(start)) place.starts.push(start);
    byPlace.set(key, place);
  }
  return [...byPlace.values()];
}

/** "Exempelartisten Sommar 2027 presale" as "Exempelartisten Sommar 2027". */
function titleOf(name: string): string {
  return name
    .replace(/\s*\bpre[- ]?sale\b\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "GÖTEBORG" as "Göteborg", "HÖGA KUSTEN" as "Höga Kusten". */
function cityName(locality: string): string {
  return locality
    .trim()
    .toLocaleLowerCase("sv")
    .replace(
      /(^|[\s-])(\p{L})/gu,
      (_, before, letter) => before + letter.toLocaleUpperCase("sv"),
    );
}

function typesOf(title: string): EventType[] {
  if (/comedy|stand-?up|humor|komik/i.test(title)) return ["stand-up"];
  if (/musical|musikal/i.test(title)) return ["musical"];
  return ["concert"];
}

const plain = (text: string) =>
  text
    .toLocaleLowerCase("sv")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
