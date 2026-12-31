import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import { type LanguageModel, oneLinerTask } from "@/lib/llm/tasks";
import type { CulturalEvent } from "./types";

export interface OneLinerResult {
  written: number;
  failed: number;
}

export interface OneLinerOptions {
  /** At most this many are asked for in a run; the rest wait for the next. */
  limit?: number;
  /** How many requests are sent at a time. */
  concurrency?: number;
}

/**
 * What the one-liner is written from: only the text the source hands over.
 * A description may hold plain facts only (Dramaten's categories).
 */
const textOf = (event: CulturalEvent) => (event.sourceText ?? "").trim();

/** A short fingerprint of the text: enough to see that it changed, not to read it. */
const hashOf = (text: string) =>
  createHash("sha256")
    .update(`${TASK_VERSION}\n${text}`)
    .digest("hex")
    .slice(0, 32);

/** Changed when the task asks for more, so every event is asked again once. */
const TASK_VERSION = "3: names";

/**
 * Writes a one-liner for each stored event among `items` that has a text and
 * has none written from that text yet. Only the sentence and a hash of the
 * text are stored. A failure is counted and logged without the text; the
 * event is asked for again in a later run.
 */
export async function writeOneLiners(
  db: Db,
  model: LanguageModel,
  items: CulturalEvent[],
  { limit = 200, concurrency = 4 }: OneLinerOptions = {},
): Promise<OneLinerResult> {
  const result: OneLinerResult = { written: 0, failed: 0 };
  const withText = items
    .map((event) => ({ event, text: textOf(event) }))
    .filter(({ text }) => text.length > 0);
  if (withText.length === 0) return result;

  const bySource = Map.groupBy(withText, ({ event }) => event.source);
  const todo: {
    id: number;
    event: CulturalEvent;
    text: string;
    hash: string;
  }[] = [];
  for (const [source, group] of bySource) {
    const rows = await db
      .select({
        id: events.id,
        externalId: events.externalId,
        oneLinerOf: events.oneLinerOf,
      })
      .from(events)
      .where(
        and(
          eq(events.source, source),
          inArray(
            events.externalId,
            group.map(({ event }) => event.externalId),
          ),
        ),
      );
    const stored = new Map(rows.map((row) => [row.externalId, row]));
    for (const { event, text } of group) {
      const row = stored.get(event.externalId);
      const hash = hashOf(text);
      if (row && row.oneLinerOf !== hash)
        todo.push({ id: row.id, event, text, hash });
    }
  }

  const queue = todo.slice(0, limit);
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { id, event, text, hash } = next;
      try {
        const { value } = await model.ask(
          oneLinerTask({
            title: event.title,
            venueName: event.venueName,
            types: event.types,
            text,
            readTypes: event.typesFromText === true,
          }),
        );
        await db
          .update(events)
          .set({
            oneLiner: value.oneLiner,
            minAge: value.minAge,
            names: value.names,
            ...(value.types ? { readTypes: value.types } : {}),
            oneLinerOf: hash,
          })
          .where(eq(events.id, id));
        result.written += 1;
      } catch (cause) {
        result.failed += 1;
        // The message only: never the venue's text.
        const message = cause instanceof Error ? cause.message : String(cause);
        console.warn(`One-liner for event ${id} failed: ${message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return result;
}
