import { stockholmDateTime } from "@/lib/events/dates";

/** Month names as Swedish, Norwegian and Danish pages write them, from January. */
const MONTHS = [
  ["januari", "januar", "jan"],
  ["februari", "februar", "feb"],
  ["mars", "marts", "mar"],
  ["april", "apr"],
  ["maj", "mai"],
  ["juni", "jun"],
  ["juli", "jul"],
  ["augusti", "august", "aug"],
  ["september", "sept", "sep"],
  ["oktober", "okt"],
  ["november", "nov"],
  ["december", "desember", "dec", "des"],
];

const MONTH_WORDS = MONTHS.flat().sort((a, b) => b.length - a.length);

// "lör 8 maj 2027 kl. 19", "3 januari, 2027, 19:30", "28. april 2027 kl. 20.00",
// "5 jan 15.00", and in figures, only with a year: "tisdag 5/1 2027 17:00".
const DATE = new RegExp(
  String.raw`(?<![\p{L}\d/])(\d{1,2})` +
    String.raw`(?:\.?\s+(${MONTH_WORDS.join("|")})\.?(?![\p{L}])|/(\d{1,2})(?=,?\s+\d{4}(?!\d)))` +
    String.raw`(?:,?\s+(\d{4})(?!\d))?` +
    String.raw`(?:,?\s+(?:kl\.?|klokken|kello|tid:?)?\s*(\d{1,2})(?:[:.](\d{2}))?(?![\d:.]\d))?`,
  "giu",
);

/**
 * Every date written in a text, in order and each once: as YYYY-MM-DD, or
 * with a time as an ISO date-time with Stockholm's offset (also right for
 * Oslo and Copenhagen). A date without a year is the first such day from a
 * month before `today` (YYYY-MM-DD). A time may follow "kl.", "klokken" or
 * "Tid:"; a lone hour counts as a time only after one of them. A day and month
 * in figures (5/1) count only with a year after them.
 */
export function writtenDates(text: string, today: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(DATE)) {
    const [whole, day, word, inFigures, year, hour, minute] = match;
    const month = inFigures
      ? Number(inFigures) - 1
      : MONTHS.findIndex((names) => names.includes((word ?? "").toLowerCase()));
    if (month < 0 || month > 11) continue;
    const date = year
      ? isoDate(Number(year), month, Number(day))
      : nextDate(month, Number(day), today);
    if (!date) continue;
    const timed =
      hour !== undefined &&
      Number(hour) < 24 &&
      (minute !== undefined || /kl|kello|tid/i.test(whole));
    const value = timed
      ? stockholmDateTime(`${date}T${hour!.padStart(2, "0")}:${minute ?? "00"}`)
      : date;
    if (value && !found.includes(value)) found.push(value);
  }
  return found;
}

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCMonth() === month && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

function nextDate(month: number, day: number, today: string): string | null {
  const monthBack = new Date(
    new Date(`${today}T00:00:00Z`).getTime() - 31 * 86_400_000,
  )
    .toISOString()
    .slice(0, 10);
  const year = Number(today.slice(0, 4));
  for (const y of [year - 1, year, year + 1]) {
    const date = isoDate(y, month, day);
    if (date && date >= monthBack) return date;
  }
  return null;
}
