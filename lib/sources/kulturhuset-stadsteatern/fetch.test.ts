// @vitest-environment node
import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import type { EventType } from "@/lib/events/types";
import { memoryPageCache, type PageCache } from "../page-cache";
import { fetchKulturhusetStadsteaternEvents } from "./fetch";

const SITE = "https://kulturhusetstadsteatern.se";
const sample = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");
const sitemap = sample("sitemap.xml");

/** Serves the sitemap (or another one) and the page samples; records what was asked. */
function site(asked: string[] = [], map = sitemap) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    if (url === `${SITE}/sitemap.xml`) return new Response(map);
    const path = url.replace(`${SITE}/`, "");
    try {
      return new Response(sample(`${path.replace("/", "_")}.html`));
    } catch {
      throw new Error(`Unexpected URL: ${url}`);
    }
  };
}

const wanting = (types: EventType[], from = "2026-12-30"): SearchCriteria => ({
  follows: [],
  interests: [{ label: "scen", types, words: [] }],
  from,
});
const everything = wanting([
  "theatre",
  "concert",
  "film",
  "exhibition",
  "circus",
]);

const fetchWith = (
  criteria: SearchCriteria,
  pages: PageCache = memoryPageCache(),
  asked: string[] = [],
  options: { maxPages?: number; map?: string } = {},
) =>
  fetchKulturhusetStadsteaternEvents(
    criteria,
    pages,
    site(asked, options.map),
    {
      pauseMs: 0,
      maxPages: options.maxPages,
    },
  );

describe("fetchKulturhusetStadsteaternEvents", () => {
  it("reads the sitemap, then the page of each event of a wanted kind", async () => {
    const asked: string[] = [];

    await fetchWith(wanting(["theatre"]), memoryPageCache(), asked);

    expect(asked).toEqual([
      `${SITE}/sitemap.xml`,
      // The newest change first.
      `${SITE}/teater/scenen-ar-din`,
      `${SITE}/barn-ung/da-da-da-0`,
      `${SITE}/teater/gruffalon-0`,
    ]);
  });

  it("makes an entry of each page's schema.org event, its kind from the path, as facts only", async () => {
    const events = await fetchWith(everything);

    expect(events.find((event) => event.title === "Astromorph")).toEqual({
      source: "kulturhuset-stadsteatern",
      externalId: "cirkus/astromorph",
      title: "Astromorph",
      description: "Cirkus, Sergels torg, Lilla scenen, plan E",
      venueName: "Kulturhuset Stadsteatern, Lilla scenen, plan E",
      city: "Stockholm",
      startDate: "2027-02-19",
      endDate: "2027-02-21",
      url: `${SITE}/cirkus/astromorph`,
      types: ["circus"],
      performances: [],
      sourceText:
        "Exempeltext: akrobatik och ljus i en föreställning om rymden.",
    });
    expect(
      events.find((event) => event.externalId === "bio/resan-till-melonia"),
    ).toMatchObject({ types: ["film"], venueName: "Skärisbiografen" });
  });

  it("gives an event on a single day its start as a performance", async () => {
    const events = await fetchWith(everything);

    expect(
      events.find((event) => event.externalId.startsWith("konserter/")),
    ).toMatchObject({
      startDate: "2027-02-06",
      endDate: "2027-02-06",
      types: ["concert"],
      performances: ["2027-02-06T19:00:00+01:00"],
    });
  });

  it("leaves out pages without dates, and what has ended", async () => {
    const titles = (await fetchWith(everything, undefined, [], {})).map(
      (event) => event.externalId,
    );
    expect(titles).not.toContain("teater/gruffalon-0");
    expect(titles).not.toContain("teater/scenen-ar-din");

    const later = await fetchWith(wanting(["film"], "2027-01-03"));
    expect(later).toEqual([]);
  });

  it("reads a page again only when the sitemap says it has changed, and keeps no text", async () => {
    const pages = memoryPageCache();
    await fetchWith(everything, pages);

    const asked: string[] = [];
    const again = await fetchWith(everything, pages, asked);
    expect(asked).toEqual([`${SITE}/sitemap.xml`]);
    expect(again.map((event) => event.title)).toContain("Astromorph");
    // Only what was read in this run has the text for the one-liner.
    expect(again.every((event) => event.sourceText === undefined)).toBe(true);
    expect(
      JSON.stringify(await pages.get(`${SITE}/cirkus/astromorph`)),
    ).not.toContain("Exempeltext");

    const changed = sitemap.replace(
      /(<loc>https:\/\/kulturhusetstadsteatern\.se\/cirkus\/astromorph<\/loc>\s*<lastmod>)[^<]+/,
      "$12026-12-31T08:00:00+00:00",
    );
    const askedAfterChange: string[] = [];
    await fetchWith(everything, pages, askedAfterChange, { map: changed });
    expect(askedAfterChange).toEqual([
      `${SITE}/sitemap.xml`,
      `${SITE}/cirkus/astromorph`,
    ]);
  });

  it("reads at most so many pages a run, the newest changes first, and gives everything read so far", async () => {
    const pages = memoryPageCache();
    const ids = (events: { externalId: string }[]) =>
      events.map((event) => event.externalId).sort();

    const first = await fetchWith(everything, pages, [], { maxPages: 2 });
    const second = await fetchWith(everything, pages, [], { maxPages: 2 });
    const asked: string[] = [];
    const third = await fetchWith(everything, pages, asked, { maxPages: 10 });

    expect(ids(first)).toEqual([
      "cirkus/astromorph",
      "utstallningar/rum-for-minnen",
    ]);
    // Then Nordan, and Scenen är din, which has no dates.
    expect(ids(second)).toEqual([
      "cirkus/astromorph",
      "konserter/nordan-ale-moller-lena-willemark",
      "utstallningar/rum-for-minnen",
    ]);
    expect(asked).toEqual([
      `${SITE}/sitemap.xml`,
      `${SITE}/bio/resan-till-melonia`,
      `${SITE}/barn-ung/da-da-da-0`,
      `${SITE}/teater/gruffalon-0`,
    ]);
    expect(ids(third)).toEqual([
      "bio/resan-till-melonia",
      "cirkus/astromorph",
      "konserter/nordan-ale-moller-lena-willemark",
      "utstallningar/rum-for-minnen",
    ]);
  });

  it("skips a page that cannot be read, and reads it in a later run", async () => {
    const pages = memoryPageCache();
    const failing = async (url: string) => {
      if (url.endsWith("/cirkus/astromorph"))
        return new Response("", { status: 404 });
      return site()(url);
    };

    const first = await fetchKulturhusetStadsteaternEvents(
      everything,
      pages,
      failing,
      {
        pauseMs: 0,
      },
    );
    const asked: string[] = [];
    await fetchWith(everything, pages, asked);

    expect(first.map((event) => event.title)).not.toContain("Astromorph");
    expect(first.length).toBeGreaterThan(0);
    expect(asked).toEqual([`${SITE}/sitemap.xml`, `${SITE}/cirkus/astromorph`]);
  });

  it("forgets pages that the sitemap no longer lists", async () => {
    const pages = memoryPageCache();
    await fetchWith(everything, pages);
    expect(await pages.get(`${SITE}/cirkus/astromorph`)).not.toBeNull();

    const without = sitemap.replace(
      /<url>\s*<loc>https:\/\/kulturhusetstadsteatern\.se\/cirkus\/astromorph<\/loc>[\s\S]*?<\/url>/,
      "",
    );
    await fetchWith(everything, pages, [], { map: without });

    expect(await pages.get(`${SITE}/cirkus/astromorph`)).toBeNull();
    expect(await pages.get(`${SITE}/bio/resan-till-melonia`)).not.toBeNull();
  });

  it("reads a sitemap entry whatever the order of its parts", async () => {
    const asked: string[] = [];
    const map = `<urlset>
      <url><lastmod>2026-12-15T10:20:44+00:00</lastmod><priority>0.5</priority>
        <loc>${SITE}/cirkus/astromorph</loc></url>
      <url><loc>${SITE}/constructor/x</loc><lastmod>2026-12-15</lastmod></url>
    </urlset>`;

    const events = await fetchWith(everything, memoryPageCache(), asked, {
      map,
    });

    expect(asked).toEqual([`${SITE}/sitemap.xml`, `${SITE}/cirkus/astromorph`]);
    expect(events.map((event) => event.title)).toEqual(["Astromorph"]);
  });

  it("leaves the title and the house out of the keywords wherever they are", async () => {
    const page = sample("cirkus_astromorph.html").replace(
      /"keywords":\s*"[^"]*"/,
      '"keywords":"Astromorph, Cirkus, Sergels torg, Lilla scenen, plan E, Kulturhuset Stadsteatern"',
    );
    const map = `<urlset><url><loc>${SITE}/cirkus/astromorph</loc><lastmod>1</lastmod></url></urlset>`;

    const [event] = await fetchKulturhusetStadsteaternEvents(
      everything,
      memoryPageCache(),
      async (url) => new Response(url.endsWith("sitemap.xml") ? map : page),
      { pauseMs: 0 },
    );

    expect(event?.description).toBe(
      "Cirkus, Sergels torg, Lilla scenen, plan E",
    );
  });

  it("asks nothing when nobody wants any of its kinds or follows anyone", async () => {
    const asked: string[] = [];

    expect(
      await fetchWith(wanting(["opera"]), memoryPageCache(), asked),
    ).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("fails clearly when the sitemap lists no events", async () => {
    await expect(
      fetchWith(everything, memoryPageCache(), [], {
        map: "<urlset></urlset>",
      }),
    ).rejects.toThrow(
      /^Kulturhuset Stadsteatern: no event pages in the sitemap/,
    );
  });
});
