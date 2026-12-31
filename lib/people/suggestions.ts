import { and, desc, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { events, people, personEvents } from "@/lib/db/schema";
import { nameText } from "@/lib/events/criteria";
import { stockholmToday } from "@/lib/events/dates";
import {
  type LanguageModel,
  type Suggestion,
  suggestionsTask,
} from "@/lib/llm/tasks";

export type { Suggestion };

/** How many starred events, and how many nearby, the model is shown. */
const STARRED = 30;
const NEARBY = 30;

/**
 * Suggestions for a person's free text and follows, built only from what
 * they wrote and starred, and from events nearby that match nothing of
 * theirs (to widen, not narrow). Never stored: shown to accept or turn
 * down. What they already follow or wrote, or turned down, is left out.
 * Null without a model or when the person is not the user's.
 */
export async function suggestFor(
  db: Db,
  userId: string,
  personId: number,
  model: LanguageModel | null,
  now: Date,
): Promise<Suggestion[] | null> {
  if (!model) return null;
  const [person] = await db
    .select()
    .from(people)
    .where(and(eq(people.id, personId), eq(people.userId, userId)));
  if (!person) return null;

  const starred = await db
    .select({ title: events.title, types: events.types, names: events.names })
    .from(personEvents)
    .innerJoin(events, eq(events.id, personEvents.eventId))
    .where(
      and(eq(personEvents.personId, personId), eq(personEvents.saved, true)),
    )
    .orderBy(desc(personEvents.firstSeenAt))
    .limit(STARRED);

  // Upcoming events in the person's region that match nothing of theirs, a
  // different handful each day.
  const today = stockholmToday(now);
  const nearby = await db
    .select({ title: events.title, types: events.types })
    .from(events)
    .where(
      and(
        gte(events.endDate, today),
        sql`(${events.region} IS NULL OR ${events.region} = ${person.region})`,
        sql`${events.id} NOT IN (SELECT event_id FROM person_events WHERE person_id = ${personId})`,
      ),
    )
    .orderBy(sql`md5(${events.id}::text || ${today})`)
    .limit(NEARBY);

  const { value } = await model.ask(
    suggestionsTask({
      freeText: person.freeText,
      follows: person.follows,
      starred: starred.map((e) => ({ ...e, names: e.names ?? [] })),
      nearby,
      dismissed: person.dismissedSuggestions,
    }),
  );

  const has = (text: string) => {
    const name = nameText(text);
    return (
      person.follows.some((follow) => nameText(follow) === name) ||
      nameText(person.freeText).includes(name) ||
      person.dismissedSuggestions.some((d) => nameText(d) === name)
    );
  };
  const seen = new Set<string>();
  return value.filter((suggestion) => {
    const key = nameText(suggestion.text);
    if (suggestion.text.trim() === "" || seen.has(key) || has(suggestion.text))
      return false;
    seen.add(key);
    return true;
  });
}

/** Remembers a turned-down suggestion. False when the person is not the user's. */
export async function dismissSuggestion(
  db: Db,
  userId: string,
  personId: number,
  text: string,
): Promise<boolean> {
  const updated = await db
    .update(people)
    .set({
      dismissedSuggestions: sql`array_append(${people.dismissedSuggestions}, ${text.trim()})`,
    })
    .where(and(eq(people.id, personId), eq(people.userId, userId)))
    .returning({ id: people.id });
  return updated.length > 0;
}
