import type { Interest } from "@/lib/events/criteria";
import { DEFAULT_INTERESTS } from "@/lib/events/default-profile";
import { EVENT_TYPES } from "@/lib/events/types";

/**
 * A simple reading of "Vad tycker personen om?" until step 14's language
 * model: each phrase between commas or lines becomes an interest that matches
 * events of any type with the phrase in the title or text. Matches words, so
 * it can be wrong both ways.
 */
export function interestsFromFreeText(freeText: string): Interest[] {
  const seen = new Set<string>();
  const interests: Interest[] = [];
  for (const phrase of freeText.split(/[,\n]/).map((part) => part.trim())) {
    const key = phrase.toLocaleLowerCase("sv");
    if (phrase === "" || seen.has(key)) continue;
    seen.add(key);
    interests.push({ label: phrase, types: [...EVENT_TYPES], words: [phrase] });
  }
  return interests;
}

/** The interests a person gets: the free text's, or the default ones if it gives none. */
export function interestsFor(freeText: string): Interest[] {
  const fromText = interestsFromFreeText(freeText);
  return fromText.length > 0 ? fromText : DEFAULT_INTERESTS;
}
