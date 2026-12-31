import { groupDuplicates, type Listing } from "./duplicates";

const listing = (overrides: Partial<Listing>): Listing => ({
  source: "dalhalla",
  title: "Exempelartisten",
  city: "Rättvik",
  startDate: "2027-07-14",
  performances: [],
  follows: [],
  ...overrides,
});

const promoters = new Set(["united-stage"]);

describe("groupDuplicates", () => {
  it("puts a followed name in one city on a shared day from two sources together, the venue's own first", () => {
    const tour = listing({
      source: "united-stage",
      title: "Exempelartisten Sommar 2027",
      city: "RÄTTVIK",
      performances: ["2027-07-14T19:00:00+02:00", "2027-07-15T19:00:00+02:00"],
      follows: ["Exempelartisten"],
    });
    const venue = listing({
      performances: ["2027-07-15T19:00:00+02:00"],
      follows: ["Exempelartisten"],
    });
    expect(groupDuplicates([tour, venue], promoters)).toEqual([[venue, tour]]);
  });

  it("puts interest matches together only by the same title", () => {
    const a = listing({ source: "a", title: "Exempelsagan!" });
    const b = listing({ source: "b", title: "exempelsagan" });
    const c = listing({ source: "c", title: "En annan saga" });
    expect(groupDuplicates([a, b, c], promoters)).toEqual([[a, b], [c]]);
  });

  it("keeps apart other cities, other days, the same source and other follows", () => {
    const base = listing({ follows: ["Exempelartisten"] });
    const items = [
      base,
      listing({ source: "x", city: "Göteborg", follows: ["Exempelartisten"] }),
      listing({
        source: "y",
        startDate: "2027-07-20",
        follows: ["Exempelartisten"],
      }),
      listing({ title: "Exempelartisten igen", follows: ["Exempelartisten"] }),
      listing({ source: "z", title: "Någon annan", follows: ["Någon annan"] }),
      listing({ source: "w", city: null, follows: ["Exempelartisten"] }),
    ];
    expect(groupDuplicates(items, promoters)).toEqual(items.map((i) => [i]));
  });
});
