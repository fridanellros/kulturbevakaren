import { setupTestDb } from "@/test/db";
import { dbPageCache, memoryPageCache, type PageCache } from "./page-cache";

const db = setupTestDb();
const now = new Date("2027-01-04T03:00:00Z");

describe.each([
  ["in the database", () => dbPageCache(db, "kulturhuset-stadsteatern", now)],
  ["in memory", () => memoryPageCache()],
])("a page cache %s", (_where, make: () => PageCache) => {
  it("remembers what was read from a page, with the page's last change", async () => {
    const pages = make();

    expect(await pages.get("https://example.com/a")).toBeNull();
    await pages.set("https://example.com/a", "2026-12-01T10:00:00Z", {
      title: "A",
    });
    await pages.set("https://example.com/b", "2026-12-02T10:00:00Z", null);

    expect(await pages.get("https://example.com/a")).toEqual({
      lastmod: "2026-12-01T10:00:00Z",
      facts: { title: "A" },
    });
    expect(await pages.get("https://example.com/b")).toEqual({
      lastmod: "2026-12-02T10:00:00Z",
      facts: null,
    });
  });

  it("forgets the pages that are no longer listed", async () => {
    const pages = make();
    await pages.set("https://example.com/a", "1", { title: "A" });
    await pages.set("https://example.com/b", "1", { title: "B" });

    await pages.keepOnly(["https://example.com/b"]);

    expect(await pages.get("https://example.com/a")).toBeNull();
    expect(await pages.get("https://example.com/b")).not.toBeNull();
  });

  it("keeps the newest reading of a page", async () => {
    const pages = make();

    await pages.set("https://example.com/a", "1", { title: "Old" });
    await pages.set("https://example.com/a", "2", { title: "New" });

    expect(await pages.get("https://example.com/a")).toEqual({
      lastmod: "2",
      facts: { title: "New" },
    });
  });
});

describe("dbPageCache", () => {
  it("keeps each source's pages apart, and keeps them between runs", async () => {
    await dbPageCache(db, "a", now).set("https://example.com/x", "1", {
      title: "A",
    });

    expect(
      await dbPageCache(db, "b", now).get("https://example.com/x"),
    ).toBeNull();
    expect(
      await dbPageCache(db, "a", new Date()).get("https://example.com/x"),
    ).toMatchObject({ facts: { title: "A" } });
    // Forgetting is per source too.
    await dbPageCache(db, "b", now).keepOnly([]);
    expect(
      await dbPageCache(db, "a", now).get("https://example.com/x"),
    ).not.toBeNull();
  });
});
