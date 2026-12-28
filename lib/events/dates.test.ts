import { stockholmToday } from "./dates";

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
