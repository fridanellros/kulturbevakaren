import type { SearchCriteria } from "@/lib/events/criteria";
import type { CulturalEvent } from "@/lib/events/types";
import {
  type EventsCalendarSite,
  fetchEventsCalendar,
} from "../events-calendar";
import type { Fetch, HttpOptions } from "../http";

/**
 * The art gallery Liljevalchs: exhibitions, workshops and guided tours in The
 * Events Calendar, all counted as exhibitions. "Fri entré …" is not an event.
 */
export const LILJEVALCHS: EventsCalendarSite = {
  id: "liljevalchs",
  name: "Liljevalchs",
  site: "https://liljevalchs.se",
  city: "Stockholm",
  types: ["exhibition"],
  skip: /^fri entré/i,
};

export function fetchLiljevalchsEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  options: Omit<HttpOptions, "fetchFn"> = {},
): Promise<CulturalEvent[]> {
  return fetchEventsCalendar(LILJEVALCHS, criteria, fetchFn, options);
}
