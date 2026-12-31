// @vitest-environment node
import type { SearchCriteria } from "@/lib/events/criteria";
import filters from "./__fixtures__/calendar-filters.json";
import exhibitions from "./__fixtures__/exhibitions.json";
import program from "./__fixtures__/program.json";
import { fetchModernaMuseetEvents, parseDateRange } from "./fetch";

const API = "https://www.modernamuseet.se/wp-json/wp/v2";

const art = (from = "2026-12-30"): SearchCriteria => ({
  follows: [],
  interests: [
    { label: "konst", types: ["exhibition"], words: [] },
    { label: "film", types: ["film"], words: [] },
  ],
  from,
});

/** Serves the samples as single short pages, and fails on any other URL. */
function fakeFetch(asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    const path = new URL(url).pathname;
    if (path.endsWith("/exhibition")) return Response.json(exhibitions);
    if (path.endsWith("/event")) return Response.json(program);
    if (path.endsWith("/moderna_calendar_filter"))
      return Response.json(filters);
    throw new Error(`Unexpected URL: ${url}`);
  };
}

const fetchAll = (criteria = art()) =>
  fetchModernaMuseetEvents(criteria, fakeFetch());

describe("parseDateRange", () => {
  it("allows any spacing, non-breaking spaces and em dashes too", () => {
    expect(parseDateRange("21.2\u00a0–\u00a09.5\u00a02027")).toEqual({
      start: "2027-02-21",
      end: "2027-05-09",
    });
    expect(parseDateRange("18.11  2026 — 24.1\n2027")).toEqual({
      start: "2026-11-18",
      end: "2027-01-24",
    });
  });

  it("reads the museum's day.month dates, with the year once or twice", () => {
    expect(parseDateRange("26.1 2027")).toEqual({
      start: "2027-01-26",
      end: "2027-01-26",
    });
    expect(parseDateRange("21.2–9.5 2027")).toEqual({
      start: "2027-02-21",
      end: "2027-05-09",
    });
    expect(parseDateRange("18.11 2026–24.1 2027")).toEqual({
      start: "2026-11-18",
      end: "2027-01-24",
    });
  });

  it("gives nothing for a text that is not a date", () => {
    expect(parseDateRange("")).toBeNull();
    expect(parseDateRange("Hela våren")).toBeNull();
  });
});

describe("fetchModernaMuseetEvents", () => {
  it("asks for the exhibitions of the last three years, the program of the last year, and the program's filters", async () => {
    const asked: string[] = [];

    await fetchModernaMuseetEvents(art(), fakeFetch(asked));

    expect(asked).toEqual([
      `${API}/moderna_calendar_filter?per_page=100&_fields=id,name`,
      `${API}/exhibition?per_page=100&after=2023-12-30T00:00:00&_fields=id,link,title,acf.dates,excerpt,content&offset=0`,
      `${API}/event?per_page=100&after=2025-12-30T00:00:00&_fields=id,link,title,date_range,moderna_calendar_filter,excerpt,content&offset=0`,
    ]);
  });

  it("makes an exhibition of each dated exhibition in Stockholm, in Swedish, as facts only", async () => {
    const events = await fetchAll();

    expect(
      events.find((event) => event.title === "Monir Shahroudy Farmanfarmaian"),
    ).toEqual({
      source: "moderna-museet",
      externalId: expect.stringMatching(/^exhibition-\d+$/),
      title: "Monir Shahroudy Farmanfarmaian",
      description: "",
      venueName: "Moderna Museet",
      city: "Stockholm",
      startDate: "2026-10-03",
      endDate: "2027-02-28",
      url: "https://www.modernamuseet.se/sv/stockholm/utstallningar/monir-shahroudy-farmanfarmaian/",
      types: ["exhibition"],
      performances: [],
    });
    expect(
      events.filter((event) => !event.url?.includes("/sv/stockholm/")),
    ).toEqual([]);
  });

  it("leaves out exhibitions without dates (such as pages within one) and those that have ended", async () => {
    const titles = (await fetchAll()).map((event) => event.title);

    expect(titles).not.toContain("Text av curator");
    expect(titles).not.toContain("Brassaï");
  });

  it("makes an entry of each dated program item, a film when it is filtered as one, with its filters as the description", async () => {
    const events = await fetchAll();

    expect(
      events.find((event) => event.title === "Filmvisning: Monir"),
    ).toMatchObject({
      externalId: expect.stringMatching(/^program-\d+$/),
      description: "Film",
      startDate: "2026-11-27",
      endDate: "2027-02-26",
      types: ["film"],
    });
    expect(
      events.find((event) => event.title === "Studio Social"),
    ).toMatchObject({
      description: "Workshop",
      startDate: "2027-01-23",
      endDate: "2027-01-23",
      types: ["exhibition"],
    });
  });

  it("leaves out a program item that repeats an exhibition, free admission, one without a date, and one that has been", async () => {
    const events = await fetchAll();
    const titles = events.map((event) => event.title);

    expect(titles.filter((title) => title === "Remedios Varo")).toHaveLength(1);
    expect(titles).not.toContain("Shaykh Ivan Aguéli");
    expect(titles).not.toContain("Fri fredag");
    expect(titles).not.toContain("Fredrik Liew om årets nyförvärv");
    // Its exhibition has no dates: the program's entry is all there is.
    expect(events.find((event) => event.title === "Aage Gaup")).toMatchObject({
      startDate: "2026-11-18",
      endDate: "2027-01-24",
    });
  });

  it("reads the text for the one-liner, as plain text", async () => {
    const events = await fetchAll();

    expect(
      events.find((event) => event.title === "Remedios Varo")?.sourceText,
    ).toBe("Exempeltext: drömska målningar där vetenskap och magi möts.");
    expect(
      events.find((event) => event.title.startsWith("Poesikväll"))?.sourceText,
    ).toBe("Exempeltext: en kväll med dikter på svenska och persiska.");
  });

  it("asks nothing when nobody wants exhibitions or films, or follows anyone", async () => {
    const asked: string[] = [];

    expect(
      await fetchModernaMuseetEvents(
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

  it("fails clearly when an answer is not what it expects", async () => {
    await expect(
      fetchModernaMuseetEvents(art(), async () =>
        Response.json({ code: "rest_no_route" }),
      ),
    ).rejects.toThrow(/^Moderna Museet: unexpected answer/);
  });
});
