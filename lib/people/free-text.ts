import type { Interest } from "@/lib/events/criteria";
import { DEFAULT_INTERESTS } from "@/lib/events/default-profile";
import { EVENT_TYPES } from "@/lib/events/types";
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
  by: "model" | "rules" | "default";
  /** Words that stop an interest match ("Undviker"). */
  avoid: string[];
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

/** The reading without the language model: by commas, or the default. */
export function readWithoutModel(freeText: string): FreeTextReading {
  const interests = interestsFromFreeText(freeText);
  return interests.length > 0
    ? { interests, reading: { ...nothingElse, by: "rules" } }
    : {
        interests: DEFAULT_INTERESTS,
        reading: { ...nothingElse, by: "default" },
      };
}

const nothingElse = { avoid: [], age: "", when: "" };

/**
 * The model's answer, tidied: trimmed, long enough words, each once. An
 * interest whose words were all too short is dropped.
 */
function fromModel(answer: Interpretation): FreeTextReading {
  const interests = answer.interests.flatMap((interest) => {
    const label = interest.label.trim();
    const types = EVENT_TYPES.filter((type) => interest.types.includes(type));
    const kept = words(interest.words);
    // No words means every event of the types: only when none were meant.
    const tooShort = interest.words.length > 0 && kept.length === 0;
    return label && types.length > 0 && !tooShort
      ? [{ label, types, words: kept }]
      : [];
  });
  return {
    interests: interests.length > 0 ? interests : DEFAULT_INTERESTS,
    reading: {
      by: "model",
      avoid: words(answer.avoid),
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

/** The interests without the language model: the free text's, or the default ones. */
export function interestsFor(freeText: string): Interest[] {
  return readWithoutModel(freeText).interests;
}
