// @vitest-environment node
import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import { fetchMillesgardenEvents, pageLines, parseSwedishRange } from "./fetch";

const SITE = "https://www.millesgarden.se";
const sample = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

const pages: Record<string, string> = {
  [`${SITE}/utstallningar/aktuella-utstallningar-pa-millesgarden`]:
    sample("aktuella.html"),
  [`${SITE}/utstallningar/kommande-utstallningar`]: sample("kommande.html"),
  [`${SITE}/besoka-museet/kalendarium-och-evenemang`]:
    sample("kalendarium.html"),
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

const fetchAll = (criteria = art(), asked: string[] = []) =>
  fetchMillesgardenEvents(criteria, fakeFetch(asked));

describe("parseSwedishRange", () => {
  it("reads a range of Swedish dates, the start's year from the end when it has none", () => {
    expect(parseSwedishRange("12 september 2026 - 29 mars 2027")).toEqual({
      start: "2026-09-12",
      end: "2027-03-29",
    });
    expect(parseSwedishRange("17 april - 19 september 2027")).toEqual({
      start: "2027-04-17",
      end: "2027-09-19",
    });
    expect(parseSwedishRange("16 nov 2027 – 16 jan 2028")).toEqual({
      start: "2027-11-16",
      end: "2028-01-16",
    });
    expect(parseSwedishRange("Hela sommaren")).toBeNull();
  });
});

describe("pageLines", () => {
  it("ends a line only at a block tag, as a browser does, not at a line break in the HTML", () => {
    expect(
      pageLines("<p>Allmän visning - Liv i\n      färg och form</p>"),
    ).toEqual(["Allmän visning - Liv i färg och form"]);
  });

  it("turns a page into its lines of text, without tags, spaces or empty lines", () => {
    expect(
      pageLines(
        "<h2> <p>LIV I FÄRG &amp; FORM</p><p> Robert och Barbro Nilsson</p></h2><p>&nbsp;</p><strong>Torun –&nbsp;</strong><strong>Tidlös <br>17 april</strong>",
      ),
    ).toEqual([
      "LIV I FÄRG & FORM",
      "Robert och Barbro Nilsson",
      "Torun – Tidlös",
      "17 april",
    ]);
  });
});

describe("fetchMillesgardenEvents", () => {
  it("reads the current and coming exhibitions and the calendar", async () => {
    const asked: string[] = [];

    await fetchAll(art(), asked);

    expect(asked).toEqual(Object.keys(pages));
  });

  it("makes an exhibition of each title and its dates, the title in capitals put in sentence case", async () => {
    const events = await fetchAll();

    expect(events.filter((event) => event.performances.length === 0)).toEqual([
      {
        source: "millesgarden",
        externalId: "liv-i-farg-form-robert-och-barbro-nilsson",
        title: "Liv i färg & form – Robert och Barbro Nilsson",
        description: "",
        venueName: "Millesgården",
        city: "Lidingö",
        startDate: "2026-09-12",
        endDate: "2027-03-29",
        url: `${SITE}/utstallningar/aktuella-utstallningar-pa-millesgarden`,
        types: ["exhibition"],
        performances: [],
        sourceText:
          "Exempeltext: mattor, vävnader och skulpturer av ett konstnärspar.",
      },
      expect.objectContaining({
        externalId: "torun-tidlos-i-silver",
        title: "Torun – Tidlös i silver",
        startDate: "2027-04-17",
        endDate: "2027-09-19",
        url: `${SITE}/utstallningar/kommande-utstallningar`,
        sourceText: "Exempeltext: smycken i silver som följer kroppens linjer.",
      }),
      expect.objectContaining({
        title: "I penselns spår – Svenska modernister",
        startDate: "2027-10-02",
        endDate: "2028-01-30",
      }),
      expect.objectContaining({
        title: "Tiny Things på Millesgården",
        startDate: "2027-11-16",
        endDate: "2028-01-16",
      }),
    ]);
  });

  it("makes one entry of each calendar item, with each time from the from date", async () => {
    const events = await fetchAll();

    expect(
      events.find((event) => event.title.startsWith("Allmän visning")),
    ).toEqual({
      source: "millesgarden",
      externalId:
        "allman-visning-av-utstallningen-robert-barbro-nilsson-liv-i-farg-och-form",
      title:
        "Allmän visning av utställningen Robert & Barbro Nilsson - Liv i färg och form",
      description: "",
      venueName: "Millesgården",
      city: "Lidingö",
      startDate: "2027-01-05",
      endDate: "2027-01-21",
      url: `${SITE}/besoka-museet/kalendarium-och-evenemang`,
      types: ["exhibition"],
      performances: ["2027-01-05T13:00:00+01:00", "2027-01-21T13:00:00+01:00"],
    });
    expect(
      events.find((event) => event.title === "Familjevisning i skulpturparken")
        ?.performances,
    ).toEqual(["2027-01-23T11:00:00+01:00"]);
  });

  it("leaves out exhibitions that have ended", async () => {
    const titles = (await fetchAll(art("2027-04-01"))).map(
      (event) => event.title,
    );

    expect(titles).not.toContain(
      "Liv i färg & form – Robert och Barbro Nilsson",
    );
    expect(titles).toContain("Torun – Tidlös i silver");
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

  it("fails clearly when the page of current exhibitions has none", async () => {
    await expect(
      fetchMillesgardenEvents(
        art(),
        async () => new Response("<html><body>Ny webbplats</body></html>"),
      ),
    ).rejects.toThrow(/^Millesgården: no current exhibition found/);
  });
});

describe("fetchMillesgardenEvents on pages written differently", () => {
  /** Serves the given pages, by the end of their path, as lines of text. */
  const site =
    (current: string[], calendar: string[] = []) =>
    async (url: string) =>
      new Response(
        `<html><body>${(url.includes("aktuella")
          ? current
          : url.includes("kalendarium")
            ? calendar
            : []
        )
          .map((line) => `<p>${line}</p>`)
          .join("")}</body></html>`,
      );

  it("reads a range with an em dash, and gives no text to an exhibition that has none", async () => {
    const events = await fetchMillesgardenEvents(
      art(),
      site([
        "Skulptur i snö",
        "12 december 2026 — 29 mars 2027",
        "Exempelutställningens långa namn",
        "1 januari 2027 - 31 maj 2027",
        "Exempeltext: en utställning om ljus och form i parken.",
      ]),
    );

    expect(
      events.map(({ title, endDate, sourceText }) => ({
        title,
        endDate,
        sourceText,
      })),
    ).toEqual([
      { title: "Skulptur i snö", endDate: "2027-03-29", sourceText: undefined },
      {
        title: "Exempelutställningens långa namn",
        endDate: "2027-05-31",
        sourceText: "Exempeltext: en utställning om ljus och form i parken.",
      },
    ]);
  });

  it("reads a calendar time with an end, and takes no month heading as a title", async () => {
    const events = await fetchMillesgardenEvents(
      art(),
      site(
        ["Skulptur i snö", "12 december 2026 - 29 mars 2027"],
        [
          "Januari 2027",
          "Tisdag 12 januari kl 13:00–14:00",
          "Visning i ateljén",
          "Söndag 31 januari kl 14.00",
          "Februari 2027",
        ],
      ),
    );

    expect(
      events
        .filter((event) => event.performances.length > 0)
        .map(({ title, performances }) => ({ title, performances })),
    ).toEqual([
      {
        title: "Visning i ateljén",
        performances: ["2027-01-12T13:00:00+01:00"],
      },
    ]);
  });
});
