// @vitest-environment node
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import type { SearchCriteria } from "@/lib/events/criteria";
import { memoryPageCache } from "./page-cache";
import { fetchVenueEvents, type Venue, venueSource } from "./venue";

const SITE = "https://arena.example";
const sample = (name: string) =>
  readFileSync(
    new URL(`./__fixtures__/venue/${name}`, import.meta.url),
    "utf8",
  );

const pages: Record<string, string> = {
  [`${SITE}/program`]: sample("list.html"),
  [`${SITE}/evenemang/exempelbandet`]: sample("exempelbandet.html"),
  [`${SITE}/evenemang/exempelkoren`]: sample("exempelkoren.html"),
  [`${SITE}/evenemang/innebandycupen`]: sample("innebandycupen.html"),
  [`${SITE}/evenemang/forra-aret`]: sample("forra-aret.html"),
  [`${SITE}/wp-json/wp/v2/konsert?per_page=100&page=1&_fields=link,modified`]:
    sample("wordpress.json"),
  [`${SITE}/evenemang/utan-rubrik`]: sample("utan-rubrik.html"),
  [`${SITE}/om-oss`]: "<html><body><h1>Om oss</h1></body></html>",
  [`${SITE}/konsert/exempelbandet`]: sample("exempelbandet.html"),
  [`${SITE}/konsert/exempelkoren`]: sample("exempelkoren.html"),
};

// A sitemap index that points to a gzipped sitemap, as Sitevision sites have.
const sitemapIndex = `<?xml version="1.0"?><sitemapindex><sitemap><loc>${SITE}/sitemap1.xml.gz</loc></sitemap></sitemapindex>`;
const sitemap = `<?xml version="1.0"?><urlset>
<url><loc>${SITE}/om-oss</loc><lastmod>2026-11-01T10:00:00+01:00</lastmod></url>
<url>
  <lastmod>2026-12-20T10:00:00+01:00</lastmod>
  <loc>${SITE}/evenemang/exempelkoren</loc>
</url>
</urlset>`;

function fakeFetch(asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
    if (url === `${SITE}/sitemapindex.xml`) return new Response(sitemapIndex);
    if (url === `${SITE}/sitemap1.xml.gz`)
      return new Response(gzipSync(sitemap));
    const page = pages[url];
    if (page === undefined) return new Response("Not found", { status: 404 });
    return new Response(page);
  };
}

const arena: Venue = {
  id: "arenan",
  name: "Arenan",
  city: "Exempelstad",
  site: SITE,
  links: { lists: ["/program"], pattern: /\/evenemang\/[a-z0-9-]+/ },
  types: ["concert"],
  skip: /innebandy/i,
};

const concerts = (from = "2027-01-01"): SearchCriteria => ({
  follows: [],
  interests: [{ label: "konsert", types: ["concert"], words: [] }],
  from,
});

const read = (
  venue: Venue = arena,
  criteria = concerts(),
  asked: string[] = [],
  pagesCache = memoryPageCache(),
) =>
  fetchVenueEvents(venue, criteria, { pages: pagesCache }, fakeFetch(asked), {
    pauseMs: 0,
    today: "2026-12-31",
  });

describe("fetchVenueEvents", () => {
  it("reads the list, then each linked page once, without the slash and without what it skips", async () => {
    const asked: string[] = [];

    await read(arena, concerts(), asked);

    expect(asked).toEqual([
      `${SITE}/program`,
      `${SITE}/evenemang/exempelbandet`,
      `${SITE}/evenemang/exempelkoren`,
      `${SITE}/evenemang/forra-aret`,
    ]);
  });

  it("makes one entry per page, with schema.org performances, the ticket link and the text for the one-liner", async () => {
    const [band] = await read();

    expect(band).toEqual({
      source: "arenan",
      externalId: "evenemang/exempelbandet",
      title: "Exempelbandet",
      description: "",
      venueName: "Arenan",
      city: "Exempelstad",
      startDate: "2027-03-12",
      endDate: "2027-03-13",
      url: `${SITE}/evenemang/exempelbandet`,
      ticketUrl: "https://www.ticketmaster.se/event/123",
      types: ["concert"],
      performances: ["2027-03-12T20:00:00+01:00", "2027-03-13T20:00:00+01:00"],
      sourceText: "Exempeltext om bandets turné.",
    });
  });

  it("reads a page without schema.org by the dates under its heading", async () => {
    const events = await read();

    expect(events[1]).toMatchObject({
      title: "Exempelkören & vänner",
      startDate: "2027-07-17",
      endDate: "2027-07-17",
      performances: ["2027-07-17T19:00:00+02:00"],
      ticketUrl: "https://www.tickster.com/sv/events/abc",
      sourceText: "Exempeltext om körens konsert.",
    });
  });

  it("reads a page without a heading by its og:title and the dates in its main part", async () => {
    const venue: Venue = {
      ...arena,
      links: { lists: ["/program"], pattern: /\/evenemang\/utan-rubrik/ },
    };
    const list = pages[`${SITE}/program`];
    pages[`${SITE}/program`] = '<a href="/evenemang/utan-rubrik">x</a>';
    try {
      expect(await read(venue)).toEqual([
        expect.objectContaining({
          title: "Exempelartisten",
          startDate: "2027-05-10",
          endDate: "2027-05-10",
          performances: [],
          sourceText: "Exempeltext om artisten.",
        }),
      ]);
    } finally {
      pages[`${SITE}/program`] = list!;
    }
  });

  it("leaves the venue's name out of a title, and skips what is cancelled", async () => {
    const venue: Venue = {
      ...arena,
      links: { lists: ["/program"], pattern: /\/evenemang\/[a-z0-9-]+/ },
    };
    const list = pages[`${SITE}/program`];
    pages[`${SITE}/program`] =
      '<a href="/evenemang/med-namn">x</a><a href="/evenemang/installt">y</a>';
    pages[`${SITE}/evenemang/med-namn`] =
      '<meta property="og:title" content="HSO - Exempelverket - Arenan" /><main><p>Torsdag 18/2 2027 19.00</p></main>';
    pages[`${SITE}/evenemang/installt`] =
      "<h1>INSTÄLLT: Exempelkonserten</h1><p>tisdag 5/1 2027 17:00</p>";
    try {
      expect((await read(venue)).map((event) => event.title)).toEqual([
        "HSO - Exempelverket",
      ]);
    } finally {
      pages[`${SITE}/program`] = list!;
    }
  });

  it("makes one entry of pages with the same title, when the venue has a page per show", async () => {
    const venue: Venue = { ...arena, skip: undefined, oneEntryPerTitle: true };
    const list = pages[`${SITE}/program`];
    pages[`${SITE}/program`] =
      '<a href="/evenemang/sagan">x</a><a href="/evenemang/sagan-2">y</a>';
    pages[`${SITE}/evenemang/sagan`] =
      "<h1>Exempelsagan</h1><p>lör 23 jan 2027 kl. 14</p>";
    pages[`${SITE}/evenemang/sagan-2`] =
      "<h1>Exempelsagan</h1><p>sön 24 jan 2027 kl. 11</p>";
    try {
      expect(await read(venue)).toEqual([
        expect.objectContaining({
          title: "Exempelsagan",
          startDate: "2027-01-23",
          endDate: "2027-01-24",
          performances: [
            "2027-01-23T14:00:00+01:00",
            "2027-01-24T11:00:00+01:00",
          ],
        }),
      ]);
    } finally {
      pages[`${SITE}/program`] = list!;
    }
  });

  it("reads a page's dates after the venue's marker, when its intro names other days", async () => {
    const venue: Venue = {
      ...arena,
      skip: undefined,
      datesAfter: "Information",
    };
    const list = pages[`${SITE}/program`];
    pages[`${SITE}/program`] = '<a href="/evenemang/forsta-kvallen">x</a>';
    pages[`${SITE}/evenemang/forsta-kvallen`] =
      "<h1>Exempelartisten</h1><p>Den 14 &amp; 15 juli 2027 två kvällar.</p>" +
      `<p>${"Exempeltext. ".repeat(80)}</p><h2>Information</h2><p>14 juli 2027 19:00</p>`;
    try {
      expect(await read(venue)).toEqual([
        expect.objectContaining({
          title: "Exempelartisten",
          startDate: "2027-07-14",
          performances: ["2027-07-14T19:00:00+02:00"],
        }),
      ]);
    } finally {
      pages[`${SITE}/program`] = list!;
    }
  });

  it("reads a cached page again when the way pages are read has changed", async () => {
    const venue: Venue = { ...arena, links: { wordpress: "konsert" } };
    const cache = memoryPageCache();
    // Stored by an older reader, with the page's own modified time.
    await cache.set(`${SITE}/konsert/exempelbandet`, "2026-12-20T10:00:00", {
      title: "Exempelbandet",
      starts: ["2027-12-31"],
      end: null,
      ticketUrl: null,
    });
    const asked: string[] = [];
    const events = await read(venue, concerts(), asked, cache);
    expect(asked).toContain(`${SITE}/konsert/exempelbandet`);
    expect(events[0]?.startDate).not.toBe("2027-12-31");
  });

  it("reads at most a number of new pages a run, the rest in later runs", async () => {
    const venue: Venue = {
      ...arena,
      links: { wordpress: "konsert" },
      maxReads: 1,
    };
    const cache = memoryPageCache();
    const asked: string[] = [];

    expect(
      (await read(venue, concerts(), asked, cache)).map((e) => e.title),
    ).toEqual(["Exempelbandet"]);
    expect(asked).toHaveLength(2);
    expect(
      (await read(venue, concerts(), [], cache)).map((e) => e.title),
    ).toEqual(["Exempelbandet", "Exempelkören & vänner"]);
  });

  it("takes the links from a sitemap, also an index of gzipped ones, with when each page changed", async () => {
    const venue: Venue = {
      ...arena,
      links: {
        sitemap: "/sitemapindex.xml",
        pattern: /\/evenemang\/[a-z0-9-]+/,
      },
    };
    const cache = memoryPageCache();
    const asked: string[] = [];

    expect(
      (await read(venue, concerts(), asked, cache)).map((e) => e.title),
    ).toEqual(["Exempelkören & vänner"]);
    expect(asked).toEqual([
      `${SITE}/sitemapindex.xml`,
      `${SITE}/sitemap1.xml.gz`,
      `${SITE}/evenemang/exempelkoren`,
    ]);
    asked.length = 0;
    await read(venue, concerts(), asked, cache);
    expect(asked).not.toContain(`${SITE}/evenemang/exempelkoren`);
  });

  it("marks the events for the model to read their types, when the venue cannot tell them", async () => {
    const venue: Venue = {
      ...arena,
      types: ["concert", "theatre"],
      typesFromText: true,
    };

    expect((await read(venue))[0]).toMatchObject({
      types: ["concert", "theatre"],
      typesFromText: true,
    });
  });

  it("gives the types of a kind of link, when the venue says", async () => {
    const venue: Venue = {
      ...arena,
      kinds: [{ pattern: /exempelkoren/, types: ["stand-up"] }],
    };

    expect((await read(venue)).map((event) => event.types)).toEqual([
      ["concert"],
      ["stand-up"],
    ]);
  });

  it("hands the text under the heading to the one-liner when the page has no description", async () => {
    const venue: Venue = { ...arena, skip: undefined };

    const cup = (await read(venue)).find((e) => e.title === "Innebandycupen");
    expect(cup?.sourceText).toBe("3 januari 2027, 19:30");
  });

  it("skips what the venue says to skip, and what has ended", async () => {
    const titles = (await read()).map((event) => event.title);

    expect(titles).toEqual(["Exempelbandet", "Exempelkören & vänner"]);
  });

  it("asks nothing when no one wants its types or follows anyone", async () => {
    const asked: string[] = [];

    expect(
      await read(
        arena,
        {
          follows: [],
          interests: [{ label: "teater", types: ["theatre"], words: [] }],
          from: "2027-01-01",
        },
        asked,
      ),
    ).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("takes the links from a WordPress type, and reads a page again only when it has changed", async () => {
    const venue: Venue = { ...arena, links: { wordpress: "konsert" } };
    const cache = memoryPageCache();
    const asked: string[] = [];

    const first = await read(venue, concerts(), asked, cache);
    expect(first.map((event) => event.externalId)).toEqual([
      "konsert/exempelbandet",
      "konsert/exempelkoren",
    ]);
    expect(asked).toHaveLength(3);

    asked.length = 0;
    const again = await read(venue, concerts(), asked, cache);
    expect(asked).toEqual([
      `${SITE}/wp-json/wp/v2/konsert?per_page=100&page=1&_fields=link,modified`,
    ]);
    // The same facts, but no venue text: it was not read this time.
    const facts = (list: typeof first) =>
      list.map((event) => ({ ...event, sourceText: undefined }));
    expect(facts(again)).toEqual(facts(first));
    expect(again[0]?.sourceText).toBeUndefined();
  });

  it("fails clearly when nothing is listed, or no page has dates", async () => {
    await expect(
      read({ ...arena, links: { lists: ["/tom"], pattern: /\/evenemang\// } }),
    ).rejects.toThrow("Arenan: ");
    await expect(
      read({ ...arena, links: { lists: ["/program"], pattern: /\/om-oss/ } }),
    ).rejects.toThrow("Arenan: no dates on any page");
  });

  it("makes a registry entry for the venue, in its region", () => {
    expect(venueSource(arena, "goteborg")).toMatchObject({
      id: "arenan",
      name: "Arenan",
      region: "goteborg",
      requiredSettings: [],
    });
  });
});
