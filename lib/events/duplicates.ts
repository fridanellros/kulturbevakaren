import { nameText } from "./criteria";

/** What is compared of an event to see whether another source lists it too. */
export interface Listing {
  source: string;
  title: string;
  city: string | null;
  startDate: string;
  /** Performances with Stockholm's offset: the first ten characters are the day. */
  performances: string[];
  /** The followed names it matches, if any. */
  follows: string[];
}

/**
 * Groups listings of the same event from different sources (a venue and a
 * promoter both list a tour's night there): the same city, a shared day,
 * and either a followed name in common or the same title. Each group has
 * the venue's own listing first (not a promoter's), else the first given.
 * Only for what is shown: every source keeps its own event.
 */
export function groupDuplicates<T extends Listing>(
  items: T[],
  promoters: ReadonlySet<string>,
): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const group = groups.find(
      (members) =>
        members.every((member) => member.source !== item.source) &&
        members.some((member) => same(member, item)),
    );
    if (group) group.push(item);
    else groups.push([item]);
  }
  return groups.map((members) =>
    // A stable sort: the venue's own first, otherwise as given.
    [...members].sort(
      (a, b) =>
        Number(promoters.has(a.source)) - Number(promoters.has(b.source)),
    ),
  );
}

function same(a: Listing, b: Listing): boolean {
  if (!a.city || !b.city || nameText(a.city) !== nameText(b.city)) return false;
  const days = (listing: Listing) =>
    listing.performances.length > 0
      ? listing.performances.map((start) => start.slice(0, 10))
      : [listing.startDate];
  const theirs = days(b);
  if (!days(a).some((day) => theirs.includes(day))) return false;
  if (a.follows.length > 0 || b.follows.length > 0)
    return a.follows.some((name) => b.follows.includes(name));
  return nameText(a.title) === nameText(b.title);
}
