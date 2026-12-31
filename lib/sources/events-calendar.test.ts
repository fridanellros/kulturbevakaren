import type { SearchCriteria } from "@/lib/events/criteria";
import sample from "./liljevalchs/__fixtures__/events.json";
import {
  type EventsCalendarSite,
  fetchEventsCalendar,
} from "./events-calendar";

const slott: EventsCalendarSite = {
  id: "exempelslottet",
  name: "Exempelslottet",
  site: "https://exempelslottet.se",
  city: "Exempelstad",
  types: ["garden", "exhibition", "concert"],
  typesFromText: true,
};

const garden = (follows: string[] = []): SearchCriteria => ({
  follows,
  interests: [{ label: "trädgård", types: ["garden"], words: [] }],
  from: "2026-12-30",
});

/** Serves the sample, with its links moved to the site, as page 1 of 1. */
function fakeFetch(asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    const moved = JSON.parse(
      JSON.stringify(sample).replaceAll("https://liljevalchs.se", slott.site),
    );
    return Response.json(moved);
  };
}

describe("fetchEventsCalendar", () => {
  it("reads any site with The Events Calendar, as the site's settings say", async () => {
    const asked: string[] = [];
    const events = await fetchEventsCalendar(slott, garden(), fakeFetch(asked));

    expect(asked[0]).toMatch(
      /^https:\/\/exempelslottet\.se\/wp-json\/tribe\/events\/v1\/events\?/,
    );
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]).toMatchObject({
      source: "exempelslottet",
      city: "Exempelstad",
      types: ["garden", "exhibition", "concert"],
      typesFromText: true,
    });
    expect(events[0]?.url).toMatch(/^https:\/\/exempelslottet\.se\//);
  });

  it("asks nothing when no one wants its types or follows anyone", async () => {
    const asked: string[] = [];
    const film: SearchCriteria = {
      follows: [],
      interests: [{ label: "film", types: ["film"], words: [] }],
      from: "2026-12-30",
    };

    expect(await fetchEventsCalendar(slott, film, fakeFetch(asked))).toEqual(
      [],
    );
    expect(asked).toEqual([]);
  });
});
