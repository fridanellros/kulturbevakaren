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
