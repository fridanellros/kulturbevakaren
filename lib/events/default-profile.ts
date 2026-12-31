import { DEFAULT_REGION } from "@/lib/regions";
import type { Interest } from "./criteria";

// The default profile's search (see defaultProfile in criteria.ts), in a
// module of its own so the browser can show it without the rest.

/** Nils Landgren plays Fasching every year. */
export const DEFAULT_FOLLOWS = ["Nils Landgren"];

export const DEFAULT_INTERESTS: Interest[] = [
  { label: "barnteater", types: ["theatre"], words: ["barn", "familj"] },
  { label: "balett", types: ["dance"], words: ["balett"] },
];

/**
 * What the "Ny person" form starts with, in plain sight: the default
 * profile's follows, and its interests as free text. Everything can be
 * changed before saving.
 */
export const PERSON_TEMPLATE = {
  follows: DEFAULT_FOLLOWS,
  freeText: DEFAULT_INTERESTS.map((interest) => interest.label).join(", "),
  birthYear: null,
  followsElsewhere: false,
  region: DEFAULT_REGION,
};
