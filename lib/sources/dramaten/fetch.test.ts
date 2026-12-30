// @vitest-environment node
import { readFileSync } from "node:fs";
import type { SearchCriteria } from "@/lib/events/criteria";
import { fetchDramatenEvents } from "./fetch";

const sample = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}.html`, import.meta.url), "utf8");

const SITE = "https://www.dramaten.se";
const pages: Record<string, string> = {
  [`${SITE}/repertoar`]: sample("repertoar"),
  [`${SITE}/repertoar/amnesi`]: sample("amnesi"),
  [`${SITE}/repertoar/hamlet`]: sample("hamlet"),
  [`${SITE}/repertoar/allt-forutom-en-stoner`]: sample(
    "allt-forutom-en-stoner",
  ),
};

async function fakeFetch(url: string): Promise<Response> {
  const page = pages[url];
  if (page === undefined) throw new Error(`Unexpected URL: ${url}`);
  return new Response(page);
}

const theatre = (from: string): SearchCriteria => ({
  follows: [],
  interests: [{ label: "teater", types: ["theatre"], words: [] }],
  from,
});

const fetchFrom = (from: string, fetchFn = fakeFetch) =>
  fetchDramatenEvents(theatre(from), fetchFn, { pauseMs: 0 });

describe("fetchDramatenEvents", () => {
  it("reads the repertoire and then each production's page, but not the guided tours", async () => {
    const asked: string[] = [];

    await fetchFrom("2027-01-01", (url) => {
      asked.push(url);
      return fakeFetch(url);
    });

    expect(asked).toEqual([
      `${SITE}/repertoar`,
      `${SITE}/repertoar/allt-forutom-en-stoner`,
      `${SITE}/repertoar/amnesi`,
      `${SITE}/repertoar/hamlet`,
    ]);
  });

  it("makes one entry per production with every performance from the from date", async () => {
    const events = await fetchFrom("2027-01-01");
    const hamlet = events.find((event) => event.title === "Hamlet");

    expect(hamlet).toMatchObject({
      source: "dramaten",
      externalId: "7492",
      title: "Hamlet",
      venueName: "Dramaten, Stora scenen",
      city: "Stockholm",
      startDate: "2027-01-10",
      endDate: "2027-04-29",
      url: `${SITE}/repertoar/hamlet`,
      types: ["theatre"],
    });
    expect(hamlet?.performances).toHaveLength(31);
    expect(hamlet?.performances[0]).toBe("2027-01-10T16:00:00+01:00");
    expect(hamlet?.performances.at(-1)).toBe("2027-04-29T19:00:00+02:00");
  });

  it("leaves out school performances, which only schools can book", async () => {
    const events = await fetchFrom("2027-01-01");
    const amnesi = events.find((event) => event.title === "Amnesi");

    expect(amnesi?.performances).toHaveLength(13);
    expect(amnesi?.endDate).toBe("2027-03-20");
  });

  it("keeps the categories as the description, so a children's production can be found", async () => {
    const events = await fetchFrom("2027-01-01");
    const byTitle = (title: string) =>
      events.find((event) => event.title === title);

    expect(byTitle("Amnesi")?.description).toBe("Barn & unga");
    expect(byTitle("Allt förutom en stoner")?.description).toBe("");
  });

  it("reads the production's description for the one-liner, as plain text", async () => {
    const events = await fetchFrom("2026-12-30");

    expect(events.find((e) => e.title === "Amnesi")?.sourceText).toBe(
      "Exempeltext om en föreställning för barn. Cirka 45 minuter.",
    );
    expect(events.find((e) => e.title === "Hamlet")).not.toHaveProperty(
      "sourceText",
    );
  });

  it("asks nothing when nobody wants theatre or follows anyone", async () => {
    const asked: string[] = [];
    const concerts: SearchCriteria = {
      follows: [],
      interests: [{ label: "jazz", types: ["concert"], words: [] }],
      from: "2027-01-01",
    };

    const events = await fetchDramatenEvents(
      concerts,
      async (url) => {
        asked.push(url);
        return fakeFetch(url);
      },
      { pauseMs: 0 },
    );

    expect(events).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("fails clearly when a page no longer has the data it expects", async () => {
    await expect(
      fetchFrom("2027-01-01", async () => new Response("<html>Ny sajt</html>")),
    ).rejects.toThrow(`Dramaten: no page data on ${SITE}/repertoar`);
  });
});
