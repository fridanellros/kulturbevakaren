import { stockholmToday } from "./dates";
import { EVENT_TYPES, type CulturalEvent, type EventType } from "./types";

/**
 * What someone wants to see. Sources use it to narrow their own queries where
 * they can; the job filters everything they return with `matchesCriteria`.
 */
export interface SearchCriteria {
  /** Wanted types ("Typer"). */
  types: EventType[];
  /** Followed artists, groups or people ("Följer"): matched in the title, whatever the type. */
  keywords: string[];
  /** ISO date, YYYY-MM-DD: only events that have not ended before this day. */
  from: string;
}

/** The criteria used until people exist: every type, from today. */
export function defaultProfile(now: Date): SearchCriteria {
  return { types: [...EVENT_TYPES], keywords: [], from: stockholmToday(now) };
}

/** Whether an event is something the criteria want. */
export function matchesCriteria(
  event: CulturalEvent,
  criteria: SearchCriteria,
): boolean {
  if (event.endDate < criteria.from) return false;
  const title = event.title.toLocaleLowerCase("sv");
  const followed = criteria.keywords.some((name) =>
    title.includes(name.toLocaleLowerCase("sv")),
  );
  return followed || event.types.some((type) => criteria.types.includes(type));
}
