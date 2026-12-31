// en-CA writes dates as YYYY-MM-DD.
const stockholmDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Stockholm",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Stockholm as YYYY-MM-DD. The server itself runs on UTC. */
export function stockholmToday(now: Date): string {
  return stockholmDate.format(now);
}

const stockholmLocal = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Turns a Stockholm local time ("2027-05-14 20:00", seconds ignored) into an
 * ISO date-time with its offset ("2027-05-14T20:00:00+02:00"), or null if it
 * is not a valid date and time.
 */
export function stockholmDateTime(local: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(local);
  if (!match) return null;
  const [, day, time] = match;
  // Stockholm is UTC+1 in winter and UTC+2 in summer: pick the offset that
  // gives back the same local time.
  for (const offset of ["+01:00", "+02:00"]) {
    const iso = `${day}T${time}:00${offset}`;
    const instant = new Date(iso);
    if (Number.isNaN(instant.getTime())) return null;
    if (stockholmLocal.format(instant) === `${day} ${time}`) return iso;
  }
  return null;
}

/**
 * The same day a number of years earlier (YYYY-MM-DD); from a leap day to
 * the 28th of February when that year has none.
 */
export function yearsBefore(date: string, years: number): string {
  const year = Number(date.slice(0, 4)) - years;
  const monthDay = date.slice(4);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return `${year}${monthDay === "-02-29" && !leap ? "-02-28" : monthDay}`;
}
