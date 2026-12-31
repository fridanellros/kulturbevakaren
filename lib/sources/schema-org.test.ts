import { schemaOrgEvents, stockholmDay } from "./schema-org";

const page = (...data: unknown[]) =>
  data
    .map(
      (item) =>
        `<script type="application/ld+json">${JSON.stringify(item)}</script>`,
    )
    .join("\n");

describe("schemaOrgEvents", () => {
  it("finds every kind of schema.org Event in a page's JSON-LD, and nothing else", () => {
    const html = page(
      { "@type": "WebSite", name: "Museet" },
      {
        "@type": "ExhibitionEvent",
        name: "Ljus &amp; skugga",
        description: "En text",
        startDate: "2026-10-03T00:00:00.000Z",
        endDate: "2027-02-07T00:00:00.000Z",
        location: { "@type": "Museum", name: "Museet" },
      },
      {
        "@graph": [
          { "@type": "Organization", name: "Huset" },
          {
            "@type": ["TheaterEvent"],
            name: "Pjäsen",
            startDate: "2027-01-14T19:00:00+01:00",
          },
        ],
      },
    );

    expect(schemaOrgEvents(html)).toEqual([
      {
        type: "ExhibitionEvent",
        name: "Ljus & skugga",
        description: "En text",
        startDate: "2026-10-03T00:00:00.000Z",
        endDate: "2027-02-07T00:00:00.000Z",
        locationName: "Museet",
      },
      {
        type: "TheaterEvent",
        name: "Pjäsen",
        description: "",
        startDate: "2027-01-14T19:00:00+01:00",
        endDate: null,
        locationName: null,
      },
    ]);
  });

  it("gives the town and the first ticket link, when the event has them", () => {
    const html = page({
      "@type": "MusicEvent",
      name: "Exempelartisten",
      startDate: "2027-07-02",
      location: {
        "@type": "Place",
        name: "Exempelparken",
        address: { "@type": "PostalAddress", addressLocality: "GÖTEBORG" },
      },
      offers: [{ "@type": "Offer", url: "https://biljett.example.se/1" }],
    });

    expect(schemaOrgEvents(html)[0]).toMatchObject({
      locationName: "Exempelparken",
      locality: "GÖTEBORG",
      offerUrl: "https://biljett.example.se/1",
    });
  });

  it("reads the script tag whatever its case and quotes", () => {
    const html = `<SCRIPT TYPE='application/ld+json'>${JSON.stringify({
      "@type": "Event",
      name: "Versaler",
      startDate: "2027-02-07",
    })}</SCRIPT>`;

    expect(schemaOrgEvents(html).map((event) => event.name)).toEqual([
      "Versaler",
    ]);
  });

  it("skips JSON-LD that does not parse, and an event without a name or start", () => {
    const html = `<script type="application/ld+json">{ not json</script>${page({
      "@type": "Event",
      name: "Utan start",
    })}`;

    expect(schemaOrgEvents(html)).toEqual([]);
  });
});

describe("stockholmDay", () => {
  it("gives the day in Stockholm of a schema.org date or date-time", () => {
    expect(stockholmDay("2027-02-07")).toBe("2027-02-07");
    expect(stockholmDay("2027-02-07T00:00:00.000Z")).toBe("2027-02-07");
    expect(stockholmDay("2027-01-14T19:00:00+01:00")).toBe("2027-01-14");
    // Late in the evening in UTC is the next day in Stockholm.
    expect(stockholmDay("2027-01-14T23:30:00Z")).toBe("2027-01-15");
  });

  it("gives nothing for a text that is not a date", () => {
    expect(stockholmDay("snart")).toBeNull();
  });
});
