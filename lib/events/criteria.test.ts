import { makeEvent } from "@/test/factories";
import {
  defaultProfile,
  matchesCriteria,
  type SearchCriteria,
} from "./criteria";
import { EVENT_TYPES } from "./types";

const criteria: SearchCriteria = {
  types: ["theatre"],
  keywords: [],
  from: "2027-01-10",
};

describe("defaultProfile", () => {
  it("wants every type, follows nobody, and starts today in Stockholm", () => {
    // 23:30 UTC is already the next day in Stockholm.
    expect(defaultProfile(new Date("2026-12-29T23:30:00Z"))).toEqual({
      types: [...EVENT_TYPES],
      keywords: [],
      from: "2026-12-30",
    });
  });
});

describe("matchesCriteria", () => {
  it("matches an event of a wanted type", () => {
    expect(
      matchesCriteria(makeEvent({ types: ["concert", "theatre"] }), criteria),
    ).toBe(true);
  });

  it("does not match an event of no wanted type", () => {
    expect(matchesCriteria(makeEvent({ types: ["concert"] }), criteria)).toBe(
      false,
    );
  });

  it("matches a followed name in the title whatever the type, ignoring case", () => {
    const followed = { ...criteria, keywords: ["Cirkus Cirkör"] };

    expect(
      matchesCriteria(
        makeEvent({ title: "CIRKUS CIRKÖR: Epifoni", types: ["concert"] }),
        followed,
      ),
    ).toBe(true);
    expect(
      matchesCriteria(
        makeEvent({ title: "Cirkus Mania", types: ["concert"] }),
        followed,
      ),
    ).toBe(false);
  });

  it("matches an event that ends on the first wanted day, not one that ended before", () => {
    expect(
      matchesCriteria(makeEvent({ endDate: "2027-01-10" }), criteria),
    ).toBe(true);
    expect(
      matchesCriteria(makeEvent({ endDate: "2027-01-09" }), criteria),
    ).toBe(false);
  });
});
