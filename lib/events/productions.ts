import type { CulturalEvent } from "./types";

const normalize = (text: string | null) =>
  (text ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("sv");

/**
 * Makes one entry per production for sources that list each performance on its
 * own: entries from the same source with the same title at the same venue
 * become one, spanning all their dates. Its id is made from the venue and the
 * title, not from a performance, so it keeps its row in the database while
 * performances pass and new ones are added.
 */
export function mergePerformances(items: CulturalEvent[]): CulturalEvent[] {
  const sorted = [...items].sort((a, b) =>
    a.startDate === b.startDate
      ? (a.performances[0] ?? "").localeCompare(b.performances[0] ?? "")
      : a.startDate.localeCompare(b.startDate),
  );
  const productions = new Map<string, CulturalEvent>();

  for (const item of sorted) {
    const key = [item.source, normalize(item.title), normalize(item.venueName)]
      .map((part) => JSON.stringify(part))
      .join(",");
    const known = productions.get(key);
    if (!known) {
      productions.set(key, {
        ...item,
        externalId: `${normalize(item.venueName)}/${normalize(item.title)}`,
        performances: [...item.performances],
      });
      continue;
    }
    if (item.endDate > known.endDate) known.endDate = item.endDate;
    known.performances = [
      ...new Set([...known.performances, ...item.performances]),
    ].sort();
    known.types = [...new Set([...known.types, ...item.types])];
  }

  return [...productions.values()];
}
