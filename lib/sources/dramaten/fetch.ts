import { z } from "zod";
import { type SearchCriteria, wantedTypes } from "@/lib/events/criteria";
import { stockholmDateTime } from "@/lib/events/dates";
import type { CulturalEvent } from "@/lib/events/types";
import { htmlToText } from "../html";
import { type Fetch, getText, type HttpOptions } from "../http";

const SITE = "https://www.dramaten.se";

/** Categories that are not performances. */
const SKIPPED_CATEGORIES = ["guidningar"];

const category = z.object({ slug: z.string(), name: z.string() });

const listSchema = z.object({
  productions: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      url: z.string(),
      location: z.string().nullish(),
      categories: z.array(category).nullish(),
    }),
  ),
});

const productionSchema = z.object({
  /** Read for the one-liner only, never stored. */
  description: z.string().nullish(),
  performances: z
    .array(
      z.object({
        startDate: z.string(),
        extraInformation: z.string().nullish(),
        venue: z.object({ name: z.string() }).nullish(),
      }),
    )
    .nullish(),
});

/** Reads the Next.js page data that Dramaten's pages carry. */
async function pageContent<T>(
  url: string,
  schema: z.ZodType<T>,
  http: HttpOptions,
): Promise<T> {
  const html = await getText("Dramaten", url, http);
  const data = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(
    html,
  )?.[1];
  if (!data) throw new Error(`Dramaten: no page data on ${url}`);
  const content = schema.safeParse(
    (JSON.parse(data) as { props?: { pageProps?: { content?: unknown } } })
      .props?.pageProps?.content,
  );
  if (!content.success) {
    throw new Error(`Dramaten: unexpected page data on ${url}`);
  }
  return content.data;
}

/**
 * Fetches the productions of Dramaten. It has no API: the repertoire page
 * lists the productions, and each production's page has its performances, so
 * a read is one request per production, made one at a time with a pause.
 * Facts only; the categories (such as "Barn & unga") become the description.
 * The page's own description is passed on as `sourceText`, for the one-liner.
 * School performances are left out.
 */
export async function fetchDramatenEvents(
  criteria: SearchCriteria,
  fetchFn: Fetch = fetch,
  {
    pauseMs = 500,
    ...options
  }: Omit<HttpOptions, "fetchFn"> & { pauseMs?: number } = {},
): Promise<CulturalEvent[]> {
  if (
    criteria.follows.length === 0 &&
    !wantedTypes(criteria).includes("theatre")
  ) {
    return [];
  }

  const http = { ...options, fetchFn };
  const list = await pageContent(`${SITE}/repertoar`, listSchema, http);
  const events: CulturalEvent[] = [];

  for (const production of list.productions) {
    const categories = production.categories ?? [];
    if (categories.some((c) => SKIPPED_CATEGORIES.includes(c.slug))) continue;

    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    const url = `${SITE}${production.url.replace(/\/$/, "")}`;
    const page = await pageContent(url, productionSchema, http);

    const performances = (page.performances ?? [])
      .filter((p) => !/skolföreställning/i.test(p.extraInformation ?? ""))
      .map((p) => ({
        at: stockholmDateTime(p.startDate),
        stage: p.venue?.name,
      }))
      .filter(
        (p): p is { at: string; stage: string | undefined } =>
          p.at !== null && p.at.slice(0, 10) >= criteria.from,
      )
      .sort((a, b) => a.at.localeCompare(b.at));
    const first = performances[0];
    const last = performances.at(-1);
    if (!first || !last) continue;

    const stage = production.location || first.stage;
    const text = htmlToText(page.description ?? "");
    events.push({
      source: "dramaten",
      externalId: String(production.id),
      title: production.title,
      description: categories.map((c) => c.name).join(" · "),
      venueName: stage ? `Dramaten, ${stage}` : "Dramaten",
      city: "Stockholm",
      startDate: first.at.slice(0, 10),
      endDate: last.at.slice(0, 10),
      url,
      types: ["theatre"],
      performances: [...new Set(performances.map((p) => p.at))],
      ...(text && { sourceText: text }),
    });
  }

  return events;
}
