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
  // Not culture, but near it: garden events, shows and courses (odling).
  "garden",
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
  /**
   * Where the event is ("stockholm", "sverige", "norden"). A local source
   * leaves it out: the job puts its events in the source's region.
   */
  region?: string | null;
  /** ISO date, YYYY-MM-DD. */
  startDate: string;
  /** ISO date, YYYY-MM-DD. */
  endDate: string;
  /** A page about the event, preferably the venue's own; never a ticket shop. */
  url: string | null;
  /** Where tickets are sold, when the source gives a ticket shop's link. */
  ticketUrl?: string | null;
  types: EventType[];
  /**
   * The source cannot tell the types (a city calendar without categories):
   * `types` is then a broad guess, and the language model reads the types
   * from the text with the one-liner (`events.read_types`).
   */
  typesFromText?: boolean;
  /**
   * Names in the venue's text (performers, composers, groups), read by the
   * language model with the one-liner; follows match them too. Never set by
   * a fetch.
   */
  names?: string[] | null;
  /**
   * When each performance starts, as ISO date-times with offset
   * (2027-01-14T19:00:00+01:00), in order. Empty when the source gives only a date range.
   */
  performances: string[];
  /**
   * The venue's own text, read while fetching so the language model can write
   * a one-liner from it (step 14), and never stored. Left out when the
   * source has no text. Visit Stockholm hands over its description (CC BY).
   */
  sourceText?: string;
  /**
   * The lowest age allowed in, when the venue's text gives one (18 år,
   * åldersgräns 20): read by the language model with the one-liner.
   */
  minAge?: number | null;
}
