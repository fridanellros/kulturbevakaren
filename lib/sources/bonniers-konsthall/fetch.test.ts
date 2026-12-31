// @vitest-environment node
import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import { fetchBonniersKonsthallEvents, listedDate } from "./fetch";

const sample = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

const SITE = "https://bonnierskonsthall.se";
const pages: Record<string, string> = {
  [`${SITE}/utstallningar/`]: sample("utstallningar.html"),
  [`${SITE}/kalender/`]: sample("kalender-1.html"),
  [`${SITE}/kalender/?query-0-page=2`]: sample("kalender-2.html"),
};

function fakeFetch(asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    const page = pages[url];
    if (page === undefined) throw new Error(`Unexpected URL: ${url}`);
    return new Response(page);
  };
}

const art = (from = "2026-12-30"): SearchCriteria => ({
  follows: [],
  interests: [{ label: "konst", types: ["exhibition"], words: [] }],
  from,
});

/** The samples were fetched on 2026-12-30. */
const fetchAll = (criteria = art(), asked: string[] = []) =>
  fetchBonniersKonsthallEvents(criteria, fakeFetch(asked), {
    today: "2026-12-30",
  });

describe("listedDate", () => {
  it("finds the year of a date listed without one by its weekday, near today", () => {
    expect(listedDate("tor 07 jan", "2026-12-30")).toBe("2027-01-07");
    expect(listedDate("ons 30 dec", "2026-12-30")).toBe("2026-12-30");
    expect(listedDate("lör 06 feb", "2026-12-30")).toBe("2027-02-06");
  });

  it("takes a year that is written out", () => {
    expect(listedDate("14 feb 2027", "2026-12-30")).toBe("2027-02-14");
  });

  it("gives nothing for a text that is not a date", () => {
    expect(listedDate("Hela våren", "2026-12-30")).toBeNull();
    expect(listedDate("tor 31 feb", "2026-12-30")).toBeNull();
  });
});

describe("fetchBonniersKonsthallEvents", () => {
  it("reads the exhibitions, then the calendar page by page while there is a next one", async () => {
    const asked: string[] = [];

    await fetchAll(art(), asked);

    expect(asked).toEqual(Object.keys(pages));
  });

  it("makes an exhibition of each current and coming exhibition, with its dates, as facts only", async () => {
    const events = await fetchAll();

    expect(
      events.find((event) => event.title === "Keith Haring / For Maria"),
    ).toEqual({
      source: "bonniers-konsthall",
      externalId: "exhibition-44269",
      title: "Keith Haring / For Maria",
      description: "",
      venueName: "Bonniers Konsthall",
      city: "Stockholm",
      // The start is listed without a year: the year before the end's.
      startDate: "2026-12-09",
      endDate: "2027-02-14",
      url: `${SITE}/utstallning/keith-haring-for-maria/`,
      types: ["exhibition"],
      performances: [],
    });
    expect(
      events.find((event) => event.title === "Leif Engström"),
    ).toMatchObject({ startDate: "2027-08-25", endDate: "2027-11-07" });
  });

  it("makes one entry of each calendar item, its days together, with its category as the description", async () => {
    const events = await fetchAll();

    expect(events.find((event) => event.title === "Babytorsdag")).toEqual({
      source: "bonniers-konsthall",
      externalId: "babytorsdag",
      title: "Babytorsdag",
      description: "Barn och familj",
      venueName: "Bonniers Konsthall",
      city: "Stockholm",
      startDate: "2027-01-07",
      endDate: "2027-02-04",
      url: `${SITE}/event/babytorsdag-65/`,
      types: ["exhibition"],
      performances: [],
    });
    // Every category, not only the first.
    expect(
      events.find((event) => event.url?.includes("medlemsworkshop")),
    ).toMatchObject({ description: "Medlemmar, Program" });
    // On both calendar pages.
    expect(events.filter((event) => event.title === "En timme konst")).toEqual([
      expect.objectContaining({
        description: "Visningar",
        startDate: "2027-01-10",
        endDate: "2027-02-14",
      }),
    ]);
    expect(
      events.find((event) => event.title.startsWith("Specialvisning")),
    ).toMatchObject({
      title:
        "Specialvisning: Keith Haring & tidigare Maria Bonnier Dahlins Stiftelses stipendiater",
    });
  });

  it("leaves out what has ended before the from date", async () => {
    const titles = (await fetchAll(art("2027-01-12"))).map(
      (event) => event.title,
    );

    expect(titles).not.toContain("Jullovsworkshop: Ljushuvet");
    expect(titles).toContain("Babytorsdag");
  });

  it("asks nothing when nobody wants exhibitions or follows anyone", async () => {
    const asked: string[] = [];

    expect(
      await fetchAll(
        {
          follows: [],
          interests: [{ label: "jazz", types: ["concert"], words: ["jazz"] }],
          from: "2026-12-30",
        },
        asked,
      ),
    ).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("fails clearly when a page no longer lists anything", async () => {
    await expect(
      fetchBonniersKonsthallEvents(
        art(),
        async () => new Response("<html><body>Ny webbplats</body></html>"),
        { today: "2026-12-30" },
      ),
    ).rejects.toThrow(/^Bonniers Konsthall: no list of exhibitions/);
  });
});
