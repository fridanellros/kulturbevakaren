// @vitest-environment node
import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import productions from "./__fixtures__/productions.json";
import shows from "./__fixtures__/shows.json";
import { fetchFolkoperanEvents, folkoperanTypes } from "./fetch";

const listing = readFileSync(
  new URL("./__fixtures__/kop-biljetter.html", import.meta.url),
  "utf8",
);

const responses: Record<string, () => Response> = {
  "https://folkoperan.se/kop-biljetter/": () => new Response(listing),
  "https://folkoperan.se/wp-json/wp/v2/fo_production?per_page=100&_fields=title,link,content":
    () => Response.json(productions),
  "https://folkoperan.se/wp-json/wp/v2/fo_production_show?per_page=100&_fields=title,link,content":
    () => Response.json(shows),
};

async function fakeFetch(url: string): Promise<Response> {
  const respond = responses[url];
  if (!respond) throw new Error(`Unexpected URL: ${url}`);
  return respond();
}

const wanting = (...types: SearchCriteria["interests"][number]["types"]) =>
  ({
    follows: [],
    interests: [{ label: "test", types, words: [] }],
    from: "2026-12-30",
  }) satisfies SearchCriteria;

const fetchAll = (criteria = wanting("opera", "concert")) =>
  fetchFolkoperanEvents(criteria, fakeFetch);

describe("fetchFolkoperanEvents", () => {
  it("makes one production of its performances, the premiere included, with the facts", async () => {
    const events = await fetchAll();
    const sommarnattens = events.find(
      (e) => e.title === "Sommarnattens leende",
    );

    expect(sommarnattens).toEqual({
      source: "folkoperan",
      externalId: "folkoperan/sommarnattens leende",
      title: "Sommarnattens leende",
      description: "",
      venueName: "Folkoperan",
      city: "Stockholm",
      startDate: "2027-01-28",
      endDate: "2027-02-07",
      url: "https://folkoperan.se/uppsattningar/sommarnattens-leende/",
      types: ["opera"],
      performances: [
        "2027-01-28T18:00:00+01:00",
        "2027-01-30T19:00:00+01:00",
        "2027-01-31T15:00:00+01:00",
        "2027-02-03T18:00:00+01:00",
        "2027-02-04T19:00:00+01:00",
        "2027-02-06T19:00:00+01:00",
        "2027-02-07T15:00:00+01:00",
      ],
    });
  });

  it("reads the production's text for the one-liner, as plain text", async () => {
    const events = await fetchAll();

    expect(events.find((e) => e.title === "Falstaff")?.sourceText).toBe(
      "Exempelrubrik Exempeltext om en komisk opera. Rekommenderas från 12 år.",
    );
  });

  it("lists each performance once, even when the page shows it twice", async () => {
    const events = await fetchAll();

    expect(events.find((e) => e.title === "Falstaff")?.performances).toEqual([
      "2027-09-15T18:00:00+02:00",
      "2027-09-16T18:00:00+02:00",
      "2027-09-18T18:00:00+02:00",
    ]);
  });

  it("makes Foajé shows concerts, linked to their own page", async () => {
    const events = await fetchAll();
    const foaje = events.find(
      (e) => e.title === "Folkoperan Foajé: Lemon Squeezy",
    );

    expect(foaje?.types).toEqual(["concert"]);
    expect(foaje?.url).toBe(
      "https://folkoperan.se/forestallningar/folkoperan-foaje-lemon-squeezy/",
    );
  });

  it("links to the ticket page when a production has no page of its own", async () => {
    const events = await fetchAll();

    expect(events.find((e) => e.title === "Nyårsgala")?.url).toBe(
      "https://folkoperan.se/kop-biljetter/",
    );
  });

  it("leaves out performances before the from date", async () => {
    const events = await fetchAll({ ...wanting("opera"), from: "2026-12-31" });

    expect(events.find((e) => e.title === "Nyårsgala")?.performances).toEqual([
      "2026-12-31T14:00:00+01:00",
      "2026-12-31T17:30:00+01:00",
    ]);
  });

  it("asks nothing when nobody wants opera or concerts or follows anyone", async () => {
    const asked: string[] = [];

    const events = await fetchFolkoperanEvents(
      wanting("dance"),
      async (url) => {
        asked.push(url);
        return fakeFetch(url);
      },
    );

    expect(events).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("fails clearly when the page no longer has the list it expects", async () => {
    await expect(
      fetchFolkoperanEvents(wanting("opera"), async (url) =>
        url.endsWith("/kop-biljetter/")
          ? new Response("<html><body>Ny sajt</body></html>")
          : fakeFetch(url),
      ),
    ).rejects.toThrow("Folkoperan: found no performances");
  });
});

describe("folkoperanTypes", () => {
  it("makes shows in the foyer concerts, however Foajé is written, and the rest opera", () => {
    for (const title of [
      "Folkoperan Foajé: Lemon Squeezy",
      "Folkoperan foajé: Jazz",
      "FOLKOPERAN FOAJE: Visor",
    ])
      expect(folkoperanTypes(title)).toEqual(["concert"]);
    expect(folkoperanTypes("Carmen")).toEqual(["opera"]);
  });
});
