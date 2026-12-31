import { writtenDates } from "./written-dates";

// Thursday 2026-12-31.
const today = "2026-12-31";

describe("writtenDates", () => {
  it.each([
    ["17 juli 2027 20:00", ["2027-07-17T20:00:00+02:00"]],
    ["3 januari, 2027, 19:30", ["2027-01-03T19:30:00+01:00"]],
    ["lör 8 maj 2027 kl. 19", ["2027-05-08T19:00:00+02:00"]],
    ["28. april 2027 kl. 20.00", ["2027-04-28T20:00:00+02:00"]],
    ["Fredag 12 mars 2027 klokken 19.30", ["2027-03-12T19:30:00+01:00"]],
    ["14 Feb 2027", ["2027-02-14"]],
    ["Datum: 1 januari 2027 Tid: 18.00 - 20.00", ["2027-01-01T18:00:00+01:00"]],
    ["6. desember 2027", ["2027-12-06"]],
    ["tisdag 5/1 2027 17:00 – 19:15", ["2027-01-05T17:00:00+01:00"]],
    ["Torsdag 18/2 2027 19.00", ["2027-02-18T19:00:00+01:00"]],
    ["lör 6/3 2027", ["2027-03-06"]],
  ])("reads %s", (text, expected) => {
    expect(writtenDates(text, today)).toEqual(expected);
  });

  it("gives a date without a year the next such day, counting a month back", () => {
    expect(writtenDates("5 jan 15.00", today)).toEqual([
      "2027-01-05T15:00:00+01:00",
    ]);
    expect(writtenDates("20 dec", today)).toEqual(["2026-12-20"]);
    expect(writtenDates("2 nov", today)).toEqual(["2027-11-02"]);
  });

  it("finds every date in a text, in order and each once", () => {
    expect(
      writtenDates(
        "Spelas 5 jan 15.00 och 6 jan 18.00. Biljetter från 1 december. Igen 5 jan 15.00.",
        today,
      ),
    ).toEqual([
      "2027-01-05T15:00:00+01:00",
      "2027-01-06T18:00:00+01:00",
      "2026-12-01",
    ]);
  });

  it("takes a day and month in figures only with a year (not 1/2 liter or 24/7)", () => {
    expect(writtenDates("1/2 liter, öppet 24/7, 31/2 2027", today)).toEqual([]);
  });

  it("does not take other words or impossible days for dates", () => {
    expect(
      writtenDates("3 majonnäs, 31 februari 2027, 12 majs", today),
    ).toEqual([]);
  });
});
