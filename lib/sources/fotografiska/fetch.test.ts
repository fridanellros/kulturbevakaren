// @vitest-environment node
import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import { fetchFotografiskaEvents } from "./fetch";

const SITE = "https://stockholm.fotografiska.com";
const sample = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

const pages: Record<string, string> = {
  [`${SITE}/sv/utstallningar`]: sample("utstallningar.html"),
  [`${SITE}/sv/events`]: sample("events.html"),
};
for (const name of [
  "exhibitions/harder-better-faster-stronger",
  "exhibitions/donald-bostrom",
  "events/nyar-pa-fotografiska-2026",
  "events/december-pa-fotografiska-2026",
  "events/ungdomsvisning-are-men-ok",
]) {
  pages[`${SITE}/sv/${name}`] = sample(`${name.replace("/", "-")}.html`);
}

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
  interests: [{ label: "foto", types: ["exhibition"], words: [] }],
  from,
});

const fetchAll = (criteria = art(), asked: string[] = []) =>
  fetchFotografiskaEvents(criteria, fakeFetch(asked), { pauseMs: 0 });

describe("fetchFotografiskaEvents", () => {
  it("reads the two lists, then each exhibition's and event's page once", async () => {
    const asked: string[] = [];

    await fetchAll(art(), asked);

    expect(asked).toEqual([
      `${SITE}/sv/utstallningar`,
      `${SITE}/sv/events`,
      `${SITE}/sv/exhibitions/donald-bostrom`,
      `${SITE}/sv/exhibitions/harder-better-faster-stronger`,
      `${SITE}/sv/events/nyar-pa-fotografiska-2026`,
      `${SITE}/sv/events/december-pa-fotografiska-2026`,
      `${SITE}/sv/events/ungdomsvisning-are-men-ok`,
    ]);
  });

  it("follows a link that ends with a slash to the same page", async () => {
    const asked: string[] = [];
    const slashed = async (url: string) => {
      const response = await fakeFetch(asked)(url);
      const html = await response.text();
      return new Response(
        html.replaceAll(
          'href="/sv/exhibitions/donald-bostrom"',
          'href="/sv/exhibitions/donald-bostrom/"',
        ),
      );
    };

    const events = await fetchFotografiskaEvents(art(), slashed, {
      pauseMs: 0,
    });

    expect(asked).toContain(`${SITE}/sv/exhibitions/donald-bostrom`);
    expect(
      events.filter((event) => event.url?.includes("donald-bostrom")),
    ).toHaveLength(1);
  });

  it("makes an exhibition of each page's schema.org event, as facts only", async () => {
    const events = await fetchAll();

    expect(
      events.find((event) => event.title === "Harder Better Faster Stronger"),
    ).toEqual({
      source: "fotografiska",
      externalId: "exhibitions/harder-better-faster-stronger",
      title: "Harder Better Faster Stronger",
      description: "",
      venueName: "Fotografiska",
      city: "Stockholm",
      startDate: "2026-10-03",
      endDate: "2027-02-07",
      url: `${SITE}/sv/exhibitions/harder-better-faster-stronger`,
      types: ["exhibition"],
      performances: [],
      sourceText:
        "Exempeltext: trettio fotografer om manlighet i en digital tid.",
    });
  });

  it("counts an event without an end as one day, and leaves out what has ended", async () => {
    const events = await fetchAll(art("2027-01-01"));

    expect(
      events.find((event) => event.externalId.startsWith("events/nyar")),
    ).toBeUndefined();
    expect(
      events.find((event) => event.externalId.startsWith("events/december")),
    ).toBeUndefined();
    expect(
      (await fetchAll()).find((event) =>
        event.externalId.startsWith("events/nyar"),
      ),
    ).toMatchObject({ startDate: "2026-12-31", endDate: "2026-12-31" });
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

  it("fails clearly when the lists link to nothing", async () => {
    await expect(
      fetchFotografiskaEvents(
        art(),
        async () => new Response("<html><body>Ny webbplats</body></html>"),
        { pauseMs: 0 },
      ),
    ).rejects.toThrow(/^Fotografiska: no exhibitions or events listed/);
  });

  it("fails clearly when a page has no schema.org event", async () => {
    await expect(
      fetchFotografiskaEvents(
        art(),
        async (url) =>
          new Response(
            url.endsWith("/sv/utstallningar")
              ? sample("utstallningar.html")
              : "<html></html>",
          ),
        { pauseMs: 0 },
      ),
    ).rejects.toThrow(/^Fotografiska: no event data on/);
  });
});
