import type { Interest } from "./criteria";

// The default profile's search (see defaultProfile in criteria.ts), in a
// module of its own so the browser can show it without the rest.

/** Nils Landgren plays Fasching every year. */
export const DEFAULT_FOLLOWS = ["Nils Landgren"];

export const DEFAULT_INTERESTS: Interest[] = [
  { label: "barnteater", types: ["theatre"], words: ["barn", "familj"] },
  { label: "balett", types: ["dance"], words: ["balett"] },
];
