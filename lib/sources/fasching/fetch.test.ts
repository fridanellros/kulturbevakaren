// @vitest-environment node
import type { SearchCriteria } from "@/lib/events/criteria";
import page1 from "./__fixtures__/page-1.json";
import page2 from "./__fixtures__/page-2.json";
import page3 from "./__fixtures__/page-3.json";
import { fetchFaschingEvents } from "./fetch";

const BASE = "https://www.fasching.se/wp-json/wp/v2/posts";
const QUERY =
  "lang=sv&per_page=3&after=2025-06-30T00:00:00&_fields=id,link,title,excerpt,content,meta.dates";

const responses: Record<string, unknown> = {
  [`${BASE}?${QUERY}&offset=0`]: page1,
  [`${BASE}?${QUERY}&offset=3`]: page2,
  [`${BASE}?${QUERY}&offset=6`]: page3,
};

/**
 * Serves the sample responses, whatever the from date (it only moves `after`),
 * and fails on any other URL.
 */
async function fakeFetch(url: string): Promise<Response> {
  const key = url.replace(/after=[^&]*/, "after=2025-06-30T00:00:00");
  if (!(key in responses)) throw new Error(`Unexpected URL: ${url}`);
  return Response.json(responses[key]);
}

const concerts = (from: string): SearchCriteria => ({
  follows: [],
  interests: [{ label: "konserter", types: ["concert"], words: [] }],
  from,
});

const fetchFrom = (from: string, fetchFn = fakeFetch) =>
  fetchFaschingEvents(concerts(from), fetchFn, { pageSize: 3 });

describe("fetchFaschingEvents", () => {
  it("reads the posts of the last 18 months, page by page until a short page", async () => {
    const asked: string[] = [];

    await fetchFrom("2026-12-30", (url) => {
      asked.push(url);
      return fakeFetch(url);
    });

    expect(asked).toEqual(Object.keys(responses));
  });

  it("makes one concert of a post, with the facts and every performance", async () => {
    const events = await fetchFrom("2026-11-30");

    expect(events.find((event) => event.externalId === "17409")).toEqual({
      source: "fasching",
      externalId: "17409",
      title: "Nils Landgren Funk Unit",
      description: "",
      venueName: "Fasching, Stora scen",
      city: "Stockholm",
      startDate: "2026-12-01",
      endDate: "2026-12-05",
      url: "https://www.fasching.se/nils-landgren-funk-unit-2026-12-01/",
      types: ["concert"],
      performances: [
        "2026-12-01T20:00:00+01:00",
        "2026-12-02T20:00:00+01:00",
        "2026-12-03T20:00:00+01:00",
        "2026-12-04T20:00:00+01:00",
        "2026-12-05T20:00:00+01:00",
      ],
    });
  });

  it("reads the post's excerpt and text for the one-liner, as plain text", async () => {
    const events = await fetchFrom("2026-11-30");

    expect(
      events.find((event) => event.externalId === "17963")?.sourceText,
    ).toBe(
      "Exempeltext: storband med ”swing”. Exempeltext om konserten, två set med paus. Gästsolist.",
    );
  });

  it("leaves out performances before the from date, and concerts that have all been", async () => {
    const events = await fetchFrom("2026-12-03");

    const landgren = events.find((event) => event.externalId === "17409");
    expect(landgren?.startDate).toBe("2026-12-03");
    expect(landgren?.performances).toHaveLength(3);
    expect(events.map((event) => event.externalId)).not.toContain("16963");
  });

  it("decodes titles and gives each time its Stockholm offset, also with extra seconds", async () => {
    const events = await fetchFrom("2026-12-30");
    const byId = (id: string) =>
      events.find((event) => event.externalId === id);

    expect(byId("18264")?.title).toBe("Kombobiljett: Tamikrest & Devon Rexi");
    expect(byId("17848")?.title).toBe("Miriam Aïda – Loving the Hero");
    expect(byId("17963")?.performances).toEqual(["2027-01-28T20:00:00+01:00"]);
    expect(byId("18312")?.performances).toEqual(["2027-05-14T20:00:00+02:00"]);
  });

  it("skips posts that are not concerts", async () => {
    const events = await fetchFrom("2026-12-30");

    expect(events.map((event) => event.externalId).sort()).toEqual([
      "17848",
      "17963",
      "18264",
      "18312",
    ]);
  });

  it("asks only for posts changed since the last read when given a time", async () => {
    const asked: string[] = [];

    const events = await fetchFaschingEvents(
      concerts("2026-12-30"),
      async (url) => {
        asked.push(url);
        return Response.json(page3);
      },
      { pageSize: 3, since: new Date("2027-01-04T03:00:00Z") },
    );

    expect(asked).toEqual([
      `${BASE}?${QUERY}&modified_after=2027-01-04T03:00:00.000Z&offset=0`,
    ]);
    expect(events.map((event) => event.externalId)).toEqual(["18312"]);
  });

  it("asks nothing when nobody wants concerts or follows anyone", async () => {
    const asked: string[] = [];
    const ballet: SearchCriteria = {
      follows: [],
      interests: [{ label: "balett", types: ["dance"], words: ["balett"] }],
      from: "2026-12-30",
    };

    const events = await fetchFaschingEvents(ballet, async (url) => {
      asked.push(url);
      return fakeFetch(url);
    });

    expect(events).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("throws when the API answers with an error status", async () => {
    const failingFetch = async () => new Response("down", { status: 503 });

    await expect(
      fetchFaschingEvents(concerts("2026-12-30"), failingFetch, {
        pageSize: 3,
        retryDelayMs: 0,
      }),
    ).rejects.toThrow(`Fasching: HTTP 503 from ${BASE}?${QUERY}&offset=0`);
  });
});
