import { z } from "zod";
import { stockholmDateTime } from "@/lib/events/dates";
import type { CulturalEvent } from "@/lib/events/types";
import { decodeHtml, htmlToText } from "../html";

/**
 * The parts of a Fasching post that we use. A post that is not a concert has
 * no list of dates (WordPress gives "" or "0" instead).
 */
const postsSchema = z.array(
  z.object({
    id: z.number().int(),
    link: z.string(),
    title: z.object({ rendered: z.string() }),
    // Read for the one-liner only, never stored.
    excerpt: z.object({ rendered: z.string() }).nullish(),
    content: z.object({ rendered: z.string() }).nullish(),
    meta: z.object({
      dates: z
        .array(
          z.object({
            date_time: z.string(),
            stage_post: z.object({ post_title: z.string() }).nullish(),
          }),
        )
        .catch([]),
    }),
  }),
);

/**
 * Turns a page of Fasching posts into concerts, one per post with each
 * performance from `from` (YYYY-MM-DD) on. Facts only: no description. The
 * post's own text is passed on as `sourceText`, for the one-liner.
 */
export function parsePosts(json: unknown, from: string): CulturalEvent[] {
  const result = postsSchema.safeParse(json);
  if (!result.success) {
    throw new Error(`Fasching: unexpected answer: ${result.error.message}`);
  }

  return result.data.flatMap((post) => {
    const performances = post.meta.dates
      .map((date) => ({
        at: stockholmDateTime(date.date_time),
        stage: date.stage_post?.post_title,
      }))
      .filter(
        (date): date is { at: string; stage: string | undefined } =>
          date.at !== null && date.at.slice(0, 10) >= from,
      )
      .sort((a, b) => a.at.localeCompare(b.at));
    const first = performances[0];
    const last = performances.at(-1);
    if (!first || !last) return [];
    const text = htmlToText(
      `${post.excerpt?.rendered ?? ""} ${post.content?.rendered ?? ""}`,
    );

    return [
      {
        source: "fasching",
        externalId: String(post.id),
        title: decodeHtml(post.title.rendered),
        description: "",
        venueName: first.stage ? `Fasching, ${first.stage}` : "Fasching",
        city: "Stockholm",
        startDate: first.at.slice(0, 10),
        endDate: last.at.slice(0, 10),
        url: post.link,
        types: ["concert"],
        performances: performances.map((date) => date.at),
        ...(text && { sourceText: text }),
      },
    ];
  });
}
