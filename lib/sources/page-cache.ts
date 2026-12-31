import { and, eq, notInArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { sourcePages } from "@/lib/db/schema";

/** What a source read from a page, and the page's last change then. */
export interface CachedPage {
  lastmod: string;
  facts: unknown;
}

/**
 * Where a source keeps what it read from each page between runs (step 16):
 * a large site is then read a few pages a run, and a page only again when it
 * has changed. Facts only, never the venue's text.
 */
export interface PageCache {
  get(url: string): Promise<CachedPage | null>;
  set(url: string, lastmod: string, facts: unknown): Promise<void>;
  /** Forgets every page but these: those the site no longer lists. */
  keepOnly(urls: string[]): Promise<void>;
}

/** A source's pages in the database (`source_pages`), kept between runs. */
export function dbPageCache(db: Db, source: string, now: Date): PageCache {
  return {
    async get(url) {
      const [row] = await db
        .select({ lastmod: sourcePages.lastmod, facts: sourcePages.facts })
        .from(sourcePages)
        .where(and(eq(sourcePages.source, source), eq(sourcePages.url, url)));
      return row ?? null;
    },
    async set(url, lastmod, facts) {
      await db
        .insert(sourcePages)
        .values({ source, url, lastmod, facts, readAt: now })
        .onConflictDoUpdate({
          target: [sourcePages.source, sourcePages.url],
          set: { lastmod, facts, readAt: now },
        });
    },
    async keepOnly(urls) {
      await db
        .delete(sourcePages)
        .where(
          and(
            eq(sourcePages.source, source),
            urls.length > 0 ? notInArray(sourcePages.url, urls) : undefined,
          ),
        );
    },
  };
}

/** A cache that lasts one run: for tests, and for a source run by hand. */
export function memoryPageCache(): PageCache {
  const pages = new Map<string, CachedPage>();
  return {
    async get(url) {
      return pages.get(url) ?? null;
    },
    async set(url, lastmod, facts) {
      pages.set(url, { lastmod, facts });
    },
    async keepOnly(urls) {
      for (const url of pages.keys())
        if (!urls.includes(url)) pages.delete(url);
    },
  };
}
