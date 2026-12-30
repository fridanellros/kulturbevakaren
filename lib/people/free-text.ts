import type { Interest } from "@/lib/events/criteria";
import { EVENT_TYPES, type EventType } from "@/lib/events/types";
import {
  type Interpretation,
  interpretTask,
  type LanguageModel,
} from "@/lib/llm/tasks";

/**
 * How a person's free text ("Vad tycker personen om?") was read, beside the
 * interests it gave: by the language model, by its commas when the model is
 * off or did not answer, or as the default profile when the text is empty.
 */
export interface Reading {
  /** "empty": no text to read. "default": an older reading that used the default profile. */
  by: "model" | "rules" | "empty" | "default";
  /** Words that stop an interest match ("Undviker"). */
  avoid: string[];
  /** Types the person does not want ("Inte"); absent in older readings. */
  skipTypes?: EventType[];
  /** Shown only, in the person's own words; empty when the text does not say. */
  age: string;
  when: string;
}

export interface FreeTextReading {
  interests: Interest[];
  reading: Reading;
}

/** Shorter search words match far too much ("jz" is in "jazz" and more). */
const MIN_WORD = 3;

/**
 * Words that only name a type (or most events of one). As search words they
 * add nothing the type does not, or match far too much ("bio" is in
 * "biografi"): the interest then covers every event of its types.
 */
const TYPE_WORDS = new Set([
  "film",
  "filmer",
  "bio",
  "biograf",
  "teater",
  "föreställning",
  "föreställningar",
  "konsert",
  "konserter",
  "musik",
  "show",
  "opera",
  "dans",
  "utställning",
  "utställningar",
  "cirkus",
  "musikal",
  "musikaler",
  "standup",
  "stand-up",
]);

/**
 * Reads the free text with the language model, and without it when it is
 * off or fails: then each phrase between commas becomes an interest. Empty
 * text gives the default interests without asking the model; so does a text
 * that only says what to avoid.
 */
export async function readFreeText(
  freeText: string,
  model: LanguageModel | null,
): Promise<FreeTextReading> {
  if (freeText.trim() === "" || !model) return readWithoutModel(freeText);
  try {
    const { value } = await model.ask(interpretTask(freeText));
    return fromModel(value);
  } catch (error) {
    // Not the text: it is the person's own words.
    console.warn(
      `${model.name} did not read the free text; reading it by its commas:`,
      error instanceof Error ? error.message : error,
    );
    return readWithoutModel(freeText);
  }
}

/** The reading without the language model: by commas; nothing for empty text. */
export function readWithoutModel(freeText: string): FreeTextReading {
  const interests = interestsFromFreeText(freeText);
  return {
    interests,
    reading: { ...nothingElse, by: freeText.trim() === "" ? "empty" : "rules" },
  };
}

const nothingElse = { avoid: [], age: "", when: "" };

/**
 * The model's answer, tidied: trimmed, long enough words, each once. An
 * interest whose words were all too short is dropped.
 */
function fromModel(answer: Interpretation): FreeTextReading {
  const skipTypes = EVENT_TYPES.filter((type) =>
    answer.skipTypes.includes(type),
  );
  const interests = answer.interests.flatMap((interest) => {
    const label = interest.label.trim();
    const types = EVENT_TYPES.filter(
      (type) => interest.types.includes(type) && !skipTypes.includes(type),
    );
    const meant = interest.words.filter(
      (word) => !TYPE_WORDS.has(word.trim().toLocaleLowerCase("sv")),
    );
    const kept = words(meant);
    // No words means every event of the types: only when none were meant.
    const tooShort = meant.length > 0 && kept.length === 0;
    return label && types.length > 0 && !tooShort
      ? [{ label, types, words: kept }]
      : [];
  });
  return {
    interests,
    reading: {
      by: "model",
      avoid: words(answer.avoid),
      skipTypes,
      age: answer.age.trim(),
      when: answer.when.trim(),
    },
  };
}

function words(all: string[]): string[] {
  const seen = new Set<string>();
  return all
    .map((word) => word.trim())
    .filter((word) => {
      const key = word.toLocaleLowerCase("sv");
      if (word.length < MIN_WORD || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/**
 * The reading without the language model: each phrase between commas or
 * lines becomes an interest that matches events of any type with the phrase
 * in the title or text. Matches words, so it can be wrong both ways.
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

/** The interests without the language model: the free text's, by its commas. */
export function interestsFor(freeText: string): Interest[] {
  return readWithoutModel(freeText).interests;
}
