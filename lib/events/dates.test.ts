import { yearsBefore, stockholmDateTime, stockholmToday } from "./dates";

describe("stockholmToday", () => {
  it("gives the date in Stockholm, not in UTC, in winter (UTC+1)", () => {
    expect(stockholmToday(new Date("2026-12-28T23:30:00Z"))).toBe("2026-12-29");
    expect(stockholmToday(new Date("2026-12-28T22:59:00Z"))).toBe("2026-12-28");
  });

  it("gives the date in Stockholm in summer (UTC+2)", () => {
    expect(stockholmToday(new Date("2027-06-30T22:30:00Z"))).toBe("2027-07-01");
    expect(stockholmToday(new Date("2027-06-30T21:59:00Z"))).toBe("2027-06-30");
  });
});

describe("stockholmDateTime", () => {
  it("adds the winter offset to a Stockholm local time", () => {
    expect(stockholmDateTime("2027-01-28 20:00:00")).toBe(
      "2027-01-28T20:00:00+01:00",
    );
  });

  it("adds the summer offset", () => {
    expect(stockholmDateTime("2027-05-14 20:00:00")).toBe(
      "2027-05-14T20:00:00+02:00",
    );
  });

  it("uses the right offset on the days the clocks change", () => {
    // Summer time starts 2027-03-28 at 02:00, ends 2027-10-31 at 03:00.
    expect(stockholmDateTime("2027-03-28 19:00")).toBe(
      "2027-03-28T19:00:00+02:00",
    );
    expect(stockholmDateTime("2027-10-31 19:00")).toBe(
      "2027-10-31T19:00:00+01:00",
    );
  });

  it("ignores extra seconds, as in 20:00:00:00", () => {
    expect(stockholmDateTime("2027-01-28 20:00:00:00")).toBe(
      "2027-01-28T20:00:00+01:00",
    );
  });

  it("gives null for something that is not a date and time", () => {
    expect(stockholmDateTime("")).toBeNull();
    expect(stockholmDateTime("snart")).toBeNull();
    expect(stockholmDateTime("2027-02-30 20:00")).toBeNull();
  });
});

describe("yearsBefore", () => {
  it("goes back whole years, from a leap day to the 28th", () => {
    expect(yearsBefore("2026-12-30", 2)).toBe("2024-12-30");
    expect(yearsBefore("2028-02-29", 2)).toBe("2026-02-28");
    expect(yearsBefore("2028-02-29", 4)).toBe("2024-02-29");
  });
});
