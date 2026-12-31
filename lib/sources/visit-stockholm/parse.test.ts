import exhibitions from "./__fixtures__/exhibitions.json";
import musicPage1 from "./__fixtures__/music-page-1.json";
import theatre from "./__fixtures__/theatre.json";
import { parseEventsPage } from "./parse";

describe("parseEventsPage", () => {
  it("maps an event to our own shape, with Swedish texts and the given types", () => {
    const { events } = parseEventsPage(theatre, ["theatre"]);

    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({
      source: "visit-stockholm",
      externalId: "2317fb54-59cc-4d68-990e-3c04857567dc",
      title: "Fåglarna",
      description: expect.stringMatching(/^Fåglarna är en nyskriven pjäs/),
      venueName: "Dramaten - Small Stage",
      city: "Stockholm",
      startDate: "2026-12-29",
      endDate: "2026-12-29",
      url: "https://www.dramaten.se/repertoar/faglarna",
      types: ["theatre"],
      performances: [],
      // The same CC BY text, handed over for the one-liner.
      sourceText: expect.stringMatching(/^Fåglarna är en nyskriven pjäs/),
    });
  });

  it("returns the next page number, or null on the last page", () => {
    expect(parseEventsPage(musicPage1, ["concert"]).nextPage).toBe(2);
    expect(parseEventsPage(theatre, ["theatre"]).nextPage).toBeNull();
  });

  it("does not need the English texts, which the app does not use", () => {
    const [first] = theatre.results;
    const swedishOnly = {
      ...theatre,
      results: [
        {
          ...first,
          title: { sv: first!.title.sv, en: null },
          description: { sv: first!.description.sv },
        },
      ],
    };

    expect(parseEventsPage(swedishOnly, ["theatre"]).events[0]?.title).toBe(
      "Fåglarna",
    );
  });

  it("links its own page when the organiser's link is a ticket seller, and keeps that as the ticket link", () => {
    const { events } = parseEventsPage(theatre, ["theatre"]);

    expect(events[1]).toMatchObject({
      url: "https://www.visitstockholm.com/events/happy-new-year-mamma-mia-the-party-2/next/",
      ticketUrl:
        "https://www.ticketmaster.se/event/happy-new-year-mamma-mia-the-party-tickets/422302255?language=en-us",
    });
    expect(events[0]?.ticketUrl).toBeUndefined();
  });

  it("keeps missing fields as null", () => {
    const { events } = parseEventsPage(exhibitions, ["exhibition"]);

    expect(events[0]?.url).toBeNull();
  });

  it("throws a clear error when the response has an unexpected shape", () => {
    expect(() => parseEventsPage({ results: "nope" }, ["theatre"])).toThrow(
      /Visit Stockholm: unexpected response/,
    );
  });
});
