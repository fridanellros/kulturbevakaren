/** The types of cultural event that a person can watch ("Typer" in the mockup). */
export const EVENT_TYPES = [
  "theatre",
  "circus",
  "musical",
  "opera",
  "dance",
  "concert",
  "exhibition",
  "film",
  "stand-up",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

/** An event in our own shape, the same for every source. */
export interface CulturalEvent {
  /** Which source the event came from, e.g. "visit-stockholm". */
  source: string;
  /** The event's id in the source. Unique together with `source`. */
  externalId: string;
  title: string;
  description: string;
  venueName: string | null;
  city: string | null;
  /** ISO date, YYYY-MM-DD. */
  startDate: string;
  /** ISO date, YYYY-MM-DD. */
  endDate: string;
  url: string | null;
  types: EventType[];
}
