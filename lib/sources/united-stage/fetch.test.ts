import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import { memoryPageCache } from "../page-cache";
import { fetchUnitedStageEvents } from "./fetch";

const fixture = (name: string) =>
  readFileSync(`${__dirname}/__fixtures__/${name}`, "utf8");

const SITE = "https://unitedstage.se";
const LIST = `${SITE}/wp-json/wp/v2/event?per_page=100&page=1&_fields=link,modified`;

function fakeFetch(asked: string[] = [], list = fixture("events.json")) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    if (url === LIST) return new Response(list);
    const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1);
    return new Response(fixture(`${slug}.html`));
  };
}

const follows = (from = "2027-01-01"): SearchCriteria => ({
  follows: ["Exempelartisten"],
  interests: [],
  from,
});

const read = (
  criteria = follows(),
  asked: string[] = [],
  pages = memoryPageCache(),
  list?: string,
) =>
  fetchUnitedStageEvents(criteria, { pages }, fakeFetch(asked, list), {
    pauseMs: 0,
  });

describe("fetchUnitedStageEvents", () => {
  it("makes one entry per venue of a tour, in the region of its town, with the tour page and the ticket link", async () => {
    const events = await read();

    expect(
      events.map(({ city, region, venueName, startDate, endDate }) => ({
        city,
        region,
        venueName,
        startDate,
        endDate,
      })),
    ).toEqual([
      {
        city: "Oslo",
        region: "norden",
        venueName: "Exempelscenen",
        startDate: "2027-06-18",
        endDate: "2027-06-18",
      },
      {
        city: "Göteborg",
        region: "goteborg",
        venueName: "Exempelparken",
        startDate: "2027-07-02",
        endDate: "2027-07-02",
      },
      {
        city: "Rättvik",
        region: "sverige",
        venueName: "Exempelbrottet",
        startDate: "2027-07-14",
        endDate: "2027-07-15",
      },
      {
        city: "Solna",
        region: "stockholm",
        venueName: "Exempelteatern",
        startDate: "2027-03-05",
        endDate: "2027-03-05",
      },
    ]);
    expect(events[1]).toMatchObject({
      source: "united-stage",
      title: "Exempelartisten Sommar 2027",
      url: `${SITE}/events/exempelartisten-sommar-2027/`,
      ticketUrl: "https://biljett.unitedtickets.se/event/1",
      types: ["concert"],
      description: "",
    });
    expect(events[3]).toMatchObject({
      title: "Exempelkomikern – Comedy",
      types: ["stand-up"],
      performances: ["2027-03-05T19:30:00+01:00"],
    });
  });

  it("leaves 'presale' and 'pre sale' out of a title", async () => {
    const asked: string[] = [];
    const only = JSON.stringify([
      { link: `${SITE}/events/exempelartisten-presale/`, modified: "x" },
    ]);
    const [event] = await read(follows(), asked, memoryPageCache(), only);
    expect(event?.title).toBe("Exempelartisten vt2027");
  });

  it("reads a page again only when it has changed", async () => {
    const pages = memoryPageCache();
    await read(follows(), [], pages);
    const asked: string[] = [];

    expect(await read(follows(), asked, pages)).toHaveLength(4);
    expect(asked).toEqual([LIST]);
  });

  it("asks nothing when no one follows anyone or wants concerts, stand-up or musicals", async () => {
    const asked: string[] = [];
    const film: SearchCriteria = {
      follows: [],
      interests: [{ label: "film", types: ["film"], words: [] }],
      from: "2027-01-01",
    };

    expect(await read(film, asked)).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("fails clearly when nothing is listed", async () => {
    await expect(read(follows(), [], memoryPageCache(), "[]")).rejects.toThrow(
      "United Stage: no events listed",
    );
  });
});
