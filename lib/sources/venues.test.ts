import { SOURCES } from "./registry";
import { VENUES } from "./venues";

describe("VENUES", () => {
  it.each(VENUES.map((entry) => [entry.venue.id, entry] as const))(
    "%s has sound settings and is in the registry, in its region",
    (_id, { venue, region, examples }) => {
      expect(venue.site).toMatch(/^https:\/\/[^/]+$/);
      expect(SOURCES.find((source) => source.id === venue.id)).toMatchObject({
        name: venue.name,
        region,
      });
      // A link to an event of the site's shape is found and kept, and what
      // the venue skips (its sport, its English pages) is not.
      for (const link of examples.events) {
        // A list page's pattern is matched in its HTML, a sitemap's on the path.
        if ("sitemap" in venue.links) expect(link).toMatch(venue.links.pattern);
        else if ("pattern" in venue.links)
          expect(`href="${link}"`).toMatch(venue.links.pattern);
        expect(venue.skip?.test(link) ?? false).toBe(false);
      }
      for (const link of examples.skipped ?? [])
        expect(venue.skip?.test(link)).toBe(true);
    },
  );

  it("has each id once", () => {
    const ids = SOURCES.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
