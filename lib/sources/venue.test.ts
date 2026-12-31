// @vitest-environment node
import { readFileSync } from "node:fs";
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

function fakeFetch(asked: string[] = []) {
  return async (url: string): Promise<Response> => {
    asked.push(url);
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
