import type { SearchCriteria } from "@/lib/events/criteria";
import { wantedTypes } from "@/lib/events/criteria";
import type { CulturalEvent } from "@/lib/events/types";
import { type Fetch, getText, type HttpOptions } from "../http";
import { schemaOrgEvents, stockholmDay } from "../schema-org";

const SITE = "https://stockholm.fotografiska.com";
const NAME = "Fotografiska";

/** The lists that link to every current and coming exhibition and event. */
const LISTS = [`${SITE}/sv/utstallningar`, `${SITE}/sv/events`];

/**
 * Fetches exhibitions and events (courses, guided tours, evenings) of
 * Fotografiska in Stockholm. The site has no open API, but each exhibition's
 * and event's page describes it as a schema.org event (ExhibitionEvent,
 * Event) with its dates. So the source reads the two lists for links, then
 * each page, one at a time with a pause: about 16 requests. Everything is
 * counted as an exhibition: nothing is asked unless someone wants exhibitions
 * or follows someone. Facts only: the page's description is passed on as
 * `sourceText`, for the one-liner.
 */
export async function fetchFotografiskaEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  {
    pauseMs = 500,
    ...options
  }: Omit<HttpOptions, "fetchFn"> & { pauseMs?: number } = {},
): Promise<CulturalEvent[]> {
  if (
    criteria.follows.length === 0 &&
    !wantedTypes(criteria).includes("exhibition")
  ) {
    return [];
  }
  const get = (url: string) => getText(NAME, url, { ...options, fetchFn });

  const paths: string[] = [];
  for (const list of LISTS) {
    const html = await get(list);
    for (const [, path] of html.matchAll(
      /href="(\/sv\/(?:exhibitions|events)\/[a-z0-9-]+)\/?"/g,
    )) {
      if (path && !paths.includes(path)) paths.push(path);
    }
  }
  if (paths.length === 0) {
    throw new Error(`${NAME}: no exhibitions or events listed`);
  }

  const events: CulturalEvent[] = [];
  for (const path of paths) {
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    const url = `${SITE}${path}`;
    const [found] = schemaOrgEvents(await get(url));
    if (!found) throw new Error(`${NAME}: no event data on ${url}`);
    const start = stockholmDay(found.startDate);
    const end = found.endDate ? stockholmDay(found.endDate) : start;
    if (!start || !end || end < criteria.from) continue;
    events.push({
      source: "fotografiska",
      externalId: path.replace(/^\/sv\//, ""),
      title: found.name,
      description: "",
      venueName: NAME,
      city: "Stockholm",
      startDate: start,
      endDate: end,
      url,
      types: ["exhibition"],
      performances: [],
      ...(found.description ? { sourceText: found.description } : {}),
    });
  }
  return events;
}
