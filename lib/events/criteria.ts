import { createHash } from "node:crypto";
import { regionName } from "@/lib/regions";
import { stockholmToday } from "./dates";
import { DEFAULT_FOLLOWS, DEFAULT_INTERESTS } from "./default-profile";
import type { CulturalEvent, EventType } from "./types";

/**
 * An interest ("Intressen") as we understand it: an event matches when it has
 * one of the types and one of the words in its title or text. No words means
 * every event of the types. Written by hand for now; from step 14 a language
 * model makes these from free text, and the label shows what we understood.
 */
export interface Interest {
  label: string;
  types: EventType[];
  words: string[];
}

/**
 * What someone wants to see. Sources use it to narrow their own queries where
 * they can; the job filters everything they return with `matchesCriteria`.
 */
export interface SearchCriteria {
  /** Followed artists, groups or people ("Följer"): matched in the title, whatever the type. */
  follows: string[];
  interests: Interest[];
  /** ISO date, YYYY-MM-DD: only events that have not ended before this day. */
  from: string;
  /** Words that stop an interest match ("Undviker"); follows still match. */
  avoid?: string[];
  /**
   * For age limits: someone younger than an event's minimum age gets no
   * interest match, and a follow match marked with the limit.
   */
  birthYear?: number | null;
  /**
   * The person's region: an event known to be elsewhere matches only a
   * follow, and only with `elsewhere`. Without a region (everyone's search,
   * for the sources), everything matches.
   */
  region?: string;
  /** Follows match outside the region too (Sweden and the Nordics). */
  elsewhere?: boolean;
  /**
   * Other ways a followed name is written ("Jocke Berg" for "Joakim Berg"),
   * by the name followed; a match is shown under that name.
   */
  aliases?: Record<string, string[]>;
}

/**
 * The criteria used until people exist, and the starting point for a new
 * person later (step 12). A neutral example, deliberately kept in code:
 * Nils Landgren plays Fasching every year.
 */
export function defaultProfile(now: Date): SearchCriteria {
  return {
    follows: DEFAULT_FOLLOWS,
    interests: DEFAULT_INTERESTS,
    from: stockholmToday(now),
  };
}

/** Every type some interest wants, for sources that can query by type. */
export function wantedTypes(criteria: SearchCriteria): EventType[] {
  return [...new Set(criteria.interests.flatMap((interest) => interest.types))];
}

/**
 * Identifies the search itself, not the day: same follows and interests give
 * the same fingerprint whatever `from` is. The job compares it with earlier
 * runs to know whether a source may only read what is new.
 */
export function criteriaFingerprint(criteria: SearchCriteria): string {
  const search = JSON.stringify({
    follows: criteria.follows,
    aliases: criteria.aliases ?? {},
    interests: criteria.interests.map(({ label, types, words }) => ({
      label,
      types,
      words,
    })),
  });
  return createHash("sha256").update(search).digest("hex").slice(0, 16);
}

const lower = (text: string) => text.toLocaleLowerCase("sv");

/**
 * A name or title for matching names: lower case, without accents, with
 * every run of other characters (hyphens, colons, spaces) one space, and a
 * space at each end so names match only as whole words.
 */
export function nameText(text: string): string {
  const plain = lower(text)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return ` ${plain} `;
}

/** Whether a name is in a text, both as nameText, as a word (or with a genitive s). */
const hasName = (text: string, name: string) =>
  name.trim() !== "" &&
  (text.includes(name) || text.includes(`${name.slice(0, -1)}s `));

/** Why an event matches: a followed name, or an interest by its label. */
export interface MatchReason {
  kind: "follows" | "interest";
  label: string;
  /** The event's minimum age, when the person is younger (follows only). */
  ageLimit?: number;
  /** Where the event is, when it is outside the person's region (follows only). */
  elsewhere?: string;
}

/** Whether an event is something the criteria want. */
export function matchesCriteria(
  event: CulturalEvent,
  criteria: SearchCriteria,
): boolean {
  return matchReasons(event, criteria).length > 0;
}

/** Every followed name and interest that the event matches; none if it has ended. */
export function matchReasons(
  event: Pick<
    CulturalEvent,
    "title" | "description" | "types" | "endDate" | "startDate" | "minAge"
  > &
    Partial<Pick<CulturalEvent, "city" | "region" | "names" | "sourceText">>,
  criteria: SearchCriteria,
): MatchReason[] {
  if (event.endDate < criteria.from) return [];

  // Age in the year of the event, or of the first day searched when it is
  // already running: by birth year only, so it can be a year too high.
  const day = event.startDate > criteria.from ? event.startDate : criteria.from;
  const tooYoung =
    criteria.birthYear != null &&
    event.minAge != null &&
    Number(day.slice(0, 4)) - criteria.birthYear < event.minAge;
  const ageLimit = tooYoung ? { ageLimit: event.minAge ?? undefined } : {};

  const outside =
    criteria.region !== undefined &&
    event.region != null &&
    event.region !== criteria.region;
  if (outside && !criteria.elsewhere) return [];
  const where = outside
    ? { elsewhere: event.city ?? regionName(event.region ?? "") }
    : {};

  const title = lower(event.title);
  // Follows are looked for in the title and the names read from the text,
  // and, while fetching, in the venue's text itself (so the event is kept
  // until its names are read).
  const names = [event.title, ...(event.names ?? []), event.sourceText ?? ""]
    .map(nameText)
    .join("");
  const text = `${title} ${lower(event.description)}`;
  const avoided = (criteria.avoid ?? []).some((word) =>
    text.includes(lower(word)),
  );
  return [
    ...criteria.follows
      .filter((name) =>
        [name, ...(criteria.aliases?.[name] ?? [])].some((spelling) =>
          hasName(names, nameText(spelling)),
        ),
      )
      .map((label) => ({
        kind: "follows" as const,
        label,
        ...ageLimit,
        ...where,
      })),
    ...criteria.interests
      .filter(
        (interest) =>
          !avoided &&
          !tooYoung &&
          !outside &&
          event.types.some((type) => interest.types.includes(type)) &&
          (interest.words.length === 0 ||
            interest.words.some((word) => text.includes(lower(word)))),
      )
      .map(({ label }) => ({ kind: "interest" as const, label })),
  ];
}
