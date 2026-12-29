import { makeEvent } from "@/test/factories";
import { mergePerformances } from "./productions";

const performance = (externalId: string, at: string) =>
  makeEvent({
    externalId,
    title: "Requiem",
    venueName: "Stora scenen",
    startDate: at.slice(0, 10),
    endDate: at.slice(0, 10),
    performances: [at],
  });

describe("mergePerformances", () => {
  it("makes one production of performances with the same title at the same venue", () => {
    const merged = mergePerformances([
      performance("p2", "2027-02-03T19:00:00+01:00"),
      performance("p1", "2027-01-14T19:00:00+01:00"),
      performance("p3", "2027-03-07T16:00:00+01:00"),
    ]);

    expect(merged).toEqual([
      makeEvent({
        externalId: "stora scenen/requiem",
        title: "Requiem",
        venueName: "Stora scenen",
        startDate: "2027-01-14",
        endDate: "2027-03-07",
        performances: [
          "2027-01-14T19:00:00+01:00",
          "2027-02-03T19:00:00+01:00",
          "2027-03-07T16:00:00+01:00",
        ],
      }),
    ]);
  });

  it("ignores case and spacing in the title, and combines the types", () => {
    const merged = mergePerformances([
      { ...performance("p1", "2027-01-14T19:00:00+01:00"), types: ["opera"] },
      {
        ...performance("p2", "2027-01-15T19:00:00+01:00"),
        title: "  REQUIEM ",
        types: ["concert"],
      },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.types).toEqual(["opera", "concert"]);
  });

  it("keeps the same title at another venue, or from another source, apart", () => {
    const merged = mergePerformances([
      performance("p1", "2027-01-14T19:00:00+01:00"),
      {
        ...performance("p2", "2027-01-15T19:00:00+01:00"),
        venueName: "Lilla scenen",
      },
      {
        ...performance("p3", "2027-01-16T19:00:00+01:00"),
        source: "ticketmaster",
      },
    ]);

    expect(merged).toHaveLength(3);
  });

  it("keeps the same id once the first performance has passed", () => {
    const before = mergePerformances([
      performance("p1", "2027-01-14T19:00:00+01:00"),
      performance("p2", "2027-02-03T19:00:00+01:00"),
    ]);
    const after = mergePerformances([
      performance("p2", "2027-02-03T19:00:00+01:00"),
    ]);

    expect(after[0]?.externalId).toBe(before[0]?.externalId);
  });
});
