import { z } from "zod";
import { EVENT_TYPES } from "@/lib/events/types";

// The two jobs a language model does for us (roadmap step 14), the same for
// every provider: the schema of the answer and the instructions. A provider
// only sends them and returns the checked answer (see LanguageModel).

/** How the free text ("Vad tycker personen om?") is understood. */
export const InterpretationSchema = z.object({
  interests: z
    .array(
      z.object({
        label: z.string(),
        types: z.array(z.enum(EVENT_TYPES)),
        words: z.array(z.string()),
      }),
    )
    .describe("What the person looks for, one entry per kind of event."),
  avoid: z
    .array(z.string())
    .describe("Words for what the person does not want to see."),
  skipTypes: z
    .array(z.enum(EVENT_TYPES))
    .describe("Types the person does not want at all, or empty."),
  age: z.string().describe("The age the events should suit, or empty."),
  when: z.string().describe("When the person prefers to go, or empty."),
});

export type Interpretation = z.infer<typeof InterpretationSchema>;

export const OneLinerSchema = z.object({
  oneLiner: z
    .string()
    .describe("One sentence in Swedish, or empty if the text says too little."),
  minAge: z
    .number()
    .int()
    .nullable()
    .describe(
      "The lowest age allowed in, when the text gives an age limit (18 år, åldersgräns 20, från 7 år); null when it does not.",
    ),
  names: z
    .array(z.string())
    .describe(
      "The performers, groups, composers, conductors, directors and writers the text names, as written; empty if none.",
    )
    .default([]),
});

/** The one-liner's answer when the source cannot tell the event's types. */
export const OneLinerWithTypesSchema = OneLinerSchema.extend({
  types: z
    .array(z.enum(EVENT_TYPES))
    .describe("The event's types, from the text; empty if it is none of them."),
});

/** What is stored from the one-liner task. */
export interface OneLiner {
  oneLiner: string | null;
  minAge: number | null;
  /** Only when asked for (readTypes). */
  types?: (typeof EVENT_TYPES)[number][];
  /** The people and groups the text names. */
  names: string[];
}

/** What the one-liner is written from. The text is read, never stored. */
export interface OneLinerInput {
  title: string;
  venueName: string | null;
  types: string[];
  text: string;
  /** The source cannot tell the types: read them from the text too. */
  readTypes?: boolean;
}

/**
 * A task as a provider sends it. The schema is plain JSON (both providers
 * turn it into a JSON schema); finish turns the checked answer into ours.
 */
export interface Task<Raw extends object, T> {
  name: string;
  system: string;
  prompt: string;
  schema: z.ZodObject & z.ZodType<Raw>;
  finish(raw: Raw): T;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

/** A provider's answer, checked against the task's schema. */
export interface Answer<T> {
  value: T;
  usage: Usage;
}

export interface LanguageModel {
  /** Provider and model, e.g. "claude-haiku-5-5". */
  name: string;
  ask<Raw extends object, T>(task: Task<Raw, T>): Promise<Answer<T>>;
}

const TYPE_LIST = EVENT_TYPES.join(", ");

export function interpretTask(
  freeText: string,
): Task<Interpretation, Interpretation> {
  return {
    name: "interpret",
    system: [
      "You turn a short Swedish description of what someone likes into search criteria for cultural events in Sweden.",
      `Event types: ${TYPE_LIST}.`,
      "garden covers gardens and growing: garden events and shows, guided garden walks, plant markets and courses in odling.",
      "For each kind of event the person wants, give a short Swedish label (as the person would say it), the types it covers, and search words.",
      "Search words are matched as lower-case substrings of Swedish event titles and descriptions, so prefer specific words and word stems that such texts use (for example storband, big band, jazz). Each word is at least three letters.",
      "Never use a word that names a whole type or most events of it, such as konsert, teater, film, bio, föreställning, musik or show: the types already cover that. When the person wants every event of a type, give the type with no words: film och bio is type film with no words, not the word bio. Avoid words that match unrelated events too (for example familj, which also matches plays about families, and short words found inside other words).",
      "Put a whole type the person does not want in skipTypes (ingen teater, inte opera), and leave it out of every interest; otherwise leave skipTypes empty.",
      "Put what the person does not want in avoid, as words that would appear in such an event's title or text (for example skräck). Only what the text says the person avoids; never guess titles.",
      "Put the person's own age in age, only when the text says how old they are or which age group they belong to (for example 8 år, tonåring, pensionär). Never infer it from what they want to see: someone who likes barnteater may be an adult taking a child. Put preferred times in when. Use a few Swedish words; leave them empty when the text does not say.",
      "Use only what the text says. Do not add interests of your own.",
    ].join("\n"),
    prompt: freeText,
    schema: InterpretationSchema,
    finish: (raw) => raw,
  };
}

/** One sentence in our own words, or null when the text says too little. */
export function oneLinerTask(
  event: OneLinerInput,
): Task<z.infer<typeof OneLinerWithTypesSchema>, OneLiner> {
  return {
    name: "one-liner",
    system: [
      "You write one sentence in Swedish, at most 20 words, that tells a reader what a cultural event is, so they can decide whether to read more on the venue's page.",
      "Write in your own words: do not copy phrases from the text. Use only facts in the text; do not invent anything.",
      "Do not repeat the title, venue or dates. If the text says nothing more than the title and the type, answer with an empty string.",
      "Also give names: every performer, group, composer, conductor, director and writer the text names, each once, as written (full names when the text gives them). A composer named through a work counts (Sibelius femte symfoni gives Sibelius, Griegs pianokonsert gives Grieg). Not venues, places, the works themselves or the organiser.",
      "Also give minAge: the lowest age allowed in, only when the text states an age limit or a lowest age (18 år, åldersgräns 20, från 7 år, 18+). A recommendation for an audience (för hela familjen, passar barn) is not a limit: then null.",
      ...(event.readTypes
        ? [
            `Also give types: which of these the event is, from the title and text: ${TYPE_LIST}. A church concert or a choir is concert, a musical is musical, a play is theatre. Leave it empty when it is none of them (a market, a sports event, a course).`,
          ]
        : []),
    ].join("\n"),
    prompt: [
      `Titel: ${event.title}`,
      `Scen: ${event.venueName ?? "okänd"}`,
      `Typ: ${event.readTypes ? "okänd" : event.types.join(", ")}`,
      `Text: ${event.text.trim() || "(ingen)"}`,
    ].join("\n"),
    // The cast: without readTypes the answer has no types, and the schema
    // asked for has none either.
    schema: (event.readTypes
      ? OneLinerWithTypesSchema
      : OneLinerSchema) as typeof OneLinerWithTypesSchema,
    finish: ({ oneLiner, minAge, types, names }) => ({
      names: [...new Set(names.map((name) => name.trim()).filter(Boolean))],
      oneLiner: oneLiner.trim() || null,
      minAge: minAge !== null && minAge > 0 && minAge < 100 ? minAge : null,
      ...(event.readTypes ? { types: [...new Set(types ?? [])] } : {}),
    }),
  };
}

export const AliasesSchema = z.object({
  names: z
    .array(
      z.object({
        name: z.string().describe("The name as given."),
        also: z
          .array(z.string())
          .describe(
            "Other ways event titles write the same name; empty if none.",
          ),
      }),
    )
    .describe("One entry per name given."),
});

/** Other ways a followed name is written, so a follow finds them too. */
export function aliasesTask(
  names: string[],
): Task<z.infer<typeof AliasesSchema>, Record<string, string[]>> {
  return {
    name: "aliases",
    system: [
      "You get names of artists, groups, composers or people that someone follows, to find their cultural events in Sweden and the Nordics.",
      "For each name, give the other ways Swedish and Nordic event titles write the very same artist: a common short form or nickname (Jocke Berg for Joakim Berg), the full name for a known short one, other transliterations (Tjajkovskij, Tchaikovsky, Tschaikowsky), and other spellings.",
      "Never give another artist, a band the person plays in, a work, or a first name or surname alone. Give nothing for a name you do not know or that has no other spelling: an empty list is the usual answer.",
    ].join("\n"),
    prompt: names.join("\n"),
    schema: AliasesSchema,
    finish: ({ names: answered }) =>
      Object.fromEntries(answered.map(({ name, also }) => [name, also])),
  };
}

export const SuggestionsSchema = z.object({
  suggestions: z
    .array(
      z.object({
        kind: z
          .enum(["follow", "interest"])
          .describe(
            "follow: a name to follow. interest: words to add to the free text.",
          ),
        text: z
          .string()
          .describe(
            "The name, or a few Swedish words as the person would write them.",
          ),
        why: z
          .string()
          .describe("One short Swedish sentence on what it is built on."),
        direction: z
          .enum(["more", "new"])
          .describe(
            "more: like what was starred. new: something different nearby.",
          ),
      }),
    )
    .describe("At most three of direction more and two of direction new."),
});

export type Suggestion = z.infer<
  typeof SuggestionsSchema
>["suggestions"][number];

/** What suggestions are built from: only what the person wrote and starred. */
export interface SuggestionInput {
  freeText: string;
  follows: string[];
  starred: { title: string; types: string[]; names: string[] }[];
  /** Events near the person that match nothing of theirs: for direction new. */
  nearby: { title: string; types: string[] }[];
  /** Turned down before: never suggest these again. */
  dismissed: string[];
}

/**
 * Suggestions for a person's free text and follows, shown to them to accept
 * or turn down: never a hidden profile. Half look like what they starred, the
 * other half deliberately elsewhere, so the suggestions do not narrow.
 */
export function suggestionsTask(
  input: SuggestionInput,
): Task<z.infer<typeof SuggestionsSchema>, Suggestion[]> {
  return {
    name: "suggestions",
    system: [
      "You help someone keep their cultural interests up to date in an app that finds events for them. They see your suggestions and accept or turn down each one; nothing changes without them.",
      "You get what they wrote about what they like (free text), the names they follow, the events they starred, and events nearby that match nothing of theirs.",
      "Give at most three suggestions of direction more, built on the starred events: a performer, group or composer that recurs or stands out in them, as a follow, or a kind of event as a few words for the free text (for example kammarmusik, nycirkus för barn). Each needs at least one starred event behind it; with nothing starred, give none of these.",
      "Give at most two of direction new: a kind of event from the nearby list that is different from what they already like, but could plausibly appeal to them. These are meant to widen their view, not to narrow it.",
      "Never suggest what they already follow or wrote, anything in the turned-down list, or a whole type alone (just konsert or teater). Write text and why in Swedish; why names what it is built on, such as the starred events, in one short sentence.",
    ].join("\n"),
    prompt: [
      `Fritext: ${input.freeText.trim() || "(tom)"}`,
      `Följer: ${input.follows.join(", ") || "(ingen)"}`,
      "Stjärnmärkta:",
      ...(input.starred.length > 0
        ? input.starred.map(
            (e) =>
              `- ${e.title} (${e.types.join(", ")})${e.names.length > 0 ? `: ${e.names.join(", ")}` : ""}`,
          )
        : ["(inga)"]),
      "I närheten, matchar inget av personens:",
      ...(input.nearby.length > 0
        ? input.nearby.map((e) => `- ${e.title} (${e.types.join(", ")})`)
        : ["(inga)"]),
      `Avböjda: ${input.dismissed.join(", ") || "(inga)"}`,
    ].join("\n"),
    schema: SuggestionsSchema,
    finish: ({ suggestions }) => suggestions,
  };
}
