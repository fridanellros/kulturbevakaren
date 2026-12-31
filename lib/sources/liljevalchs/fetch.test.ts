// @vitest-environment node
import type { SearchCriteria } from "@/lib/events/criteria";
import sample from "./__fixtures__/events.json";
import { fetchLiljevalchsEvents } from "./fetch";

const API = "https://liljevalchs.se/wp-json/tribe/events/v1/events";

const exhibitions = (from = "2026-12-30"): SearchCriteria => ({
  follows: [],
  interests: [{ label: "konst", types: ["exhibition"], words: [] }],
  from,
});

/** Serves the sample as page 1 of 1, and fails on any other URL. */
function fakeFetch(asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    if (!url.startsWith(`${API}?`)) throw new Error(`Unexpected URL: ${url}`);
    return Response.json(sample);
  };
}

describe("fetchLiljevalchsEvents", () => {
  it("asks the calendar for everything that has not ended by the from date, page by page", async () => {
    const asked: string[] = [];
    const pages = async (url: string) => {
      asked.push(url);
      const page = Number(new URL(url).searchParams.get("page"));
      return Response.json({
        ...sample,
        events: page === 1 ? sample.events : [],
        total_pages: 2,
      });
    };

    await fetchLiljevalchsEvents(exhibitions(), pages);

    expect(asked).toEqual([
      `${API}?per_page=50&start_date=2024-12-30&ends_after=2026-12-30&page=1`,
      `${API}?per_page=50&start_date=2024-12-30&ends_after=2026-12-30&page=2`,
    ]);
  });

  it("makes an exhibition of each Swedish entry, with its dates, as facts only", async () => {
    const events = await fetchLiljevalchsEvents(exhibitions(), fakeFetch());

    expect(events.find((event) => event.title === "Vårsalongen 2027")).toEqual({
      source: "liljevalchs",
      externalId: "varsalongen-2027",
      title: "Vårsalongen 2027",
      description: "Vårsalong",
      venueName: "Liljevalchs Bergstenshuset",
      city: "Stockholm",
      startDate: "2027-02-12",
      endDate: "2027-05-02",
      url: "https://liljevalchs.se/kalender/varsalongen-2027/",
      types: ["exhibition"],
      performances: [],
    });
    expect(events.some((event) => event.url?.includes("/en/"))).toBe(false);
  });

  it("makes one entry of a repeated item, with each time it starts", async () => {
    const events = await fetchLiljevalchsEvents(exhibitions(), fakeFetch());

    const tours = events.filter((event) =>
      event.title.startsWith("Guidad visning: Sara-Vide Ericson"),
    );
    expect(tours).toEqual([
      expect.objectContaining({
        externalId: "guidad-visning-sara-vide-ericson-drift",
        startDate: "2027-01-12",
        endDate: "2027-01-26",
        performances: [
          "2027-01-12T18:00:00+01:00",
          "2027-01-19T18:00:00+01:00",
          "2027-01-26T18:00:00+01:00",
        ],
      }),
    ]);
  });

  it("keeps the categories as the description, so children's workshops can be found", async () => {
    const events = await fetchLiljevalchsEvents(exhibitions(), fakeFetch());

    expect(
      events.find((event) => event.title === "Skaparverkstad: Masker"),
    ).toMatchObject({
      description: "Barn och unga, Skaparverkstad",
      startDate: "2027-01-02",
      endDate: "2027-01-06",
    });
  });

  it("leaves out what is not an event, such as free entry on Wednesdays", async () => {
    const events = await fetchLiljevalchsEvents(exhibitions(), fakeFetch());

    expect(events.map((event) => event.title)).not.toContain(
      "Fri entré på onsdagar",
    );
  });

  it("reads the entry's description for the one-liner, as plain text", async () => {
    const events = await fetchLiljevalchsEvents(exhibitions(), fakeFetch());

    expect(
      events.find((event) => event.title === "Sara-Vide Ericson, DRIFT")
        ?.sourceText,
    ).toBe("Exempeltext: målningar om is, ljus och landskap i norr.");
    expect(
      events.find((event) => event.title === "Vårsalongen 2027")?.sourceText,
    ).toBeUndefined();
  });

  it("goes back two years from a leap day to a real day", async () => {
    const asked: string[] = [];

    await fetchLiljevalchsEvents(exhibitions("2028-02-29"), fakeFetch(asked));

    expect(asked[0]).toContain("start_date=2026-02-28&");
  });

  it("takes the text of a repeated item from any of its entries, and names the house when the venue has no name", async () => {
    const tours = sample.events.filter((event) =>
      event.title.startsWith("Guidad visning: Sara-Vide Ericson"),
    );
    const changed = {
      ...sample,
      events: sample.events.map((event) =>
        event === tours[1]
          ? { ...event, description: "<p>Exempeltext: en visning.</p>" }
          : event === tours[0]
            ? { ...event, venue: { venue: " " } }
            : event,
      ),
    };

    const events = await fetchLiljevalchsEvents(exhibitions(), async () =>
      Response.json(changed),
    );

    expect(
      events.find((event) =>
        event.title.startsWith("Guidad visning: Sara-Vide Ericson"),
      ),
    ).toMatchObject({
      sourceText: "Exempeltext: en visning.",
      venueName: "Liljevalchs",
    });
  });

  it("asks nothing when nobody wants exhibitions or follows anyone", async () => {
    const asked: string[] = [];

    expect(
      await fetchLiljevalchsEvents(
        {
          follows: [],
          interests: [{ label: "jazz", types: ["concert"], words: ["jazz"] }],
          from: "2026-12-30",
        },
        fakeFetch(asked),
      ),
    ).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("fails clearly when the answer is not the calendar it expects", async () => {
    await expect(
      fetchLiljevalchsEvents(exhibitions(), async () =>
        Response.json({ code: "rest_no_route" }),
      ),
    ).rejects.toThrow(/^Liljevalchs: unexpected answer/);
  });
});
