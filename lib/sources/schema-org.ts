import { stockholmToday } from "@/lib/events/dates";
import { decodeHtml } from "./html";

/** A schema.org Event (or a kind of one, such as ExhibitionEvent) from a page. */
export interface SchemaOrgEvent {
  type: string;
  name: string;
  /** The venue's own text: for the one-liner only, never stored. */
  description: string;
  /** As written: a date (2027-02-07) or a date-time with offset. */
  startDate: string;
  endDate: string | null;
  locationName: string | null;
  /** The town (location.address.addressLocality), when given. */
  locality?: string;
  /** The first offer's link: usually where tickets are sold. */
  offerUrl?: string;
}

/**
 * Every schema.org Event in a page's JSON-LD (`<script
 * type="application/ld+json">`), also inside lists and `@graph`. A general
 * reader for venues without an API that describe their events for search
 * engines. JSON-LD that does not parse, and events without a name or a start,
 * are skipped.
 */
export function schemaOrgEvents(html: string): SchemaOrgEvent[] {
  const events: SchemaOrgEvent[] = [];
  const scripts = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const [, json] of scripts) {
    let data: unknown;
    try {
      data = JSON.parse(json ?? "");
    } catch {
      continue;
    }
    for (const item of nodes(data)) {
      const event = asEvent(item);
      if (event) events.push(event);
    }
  }
  return events;
}

function nodes(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data.flatMap(nodes);
  if (!data || typeof data !== "object") return [];
  const node = data as Record<string, unknown>;
  return [node, ...nodes(node["@graph"])];
}

function asEvent(node: Record<string, unknown>): SchemaOrgEvent | null {
  const types = [node["@type"]].flat().filter((t) => typeof t === "string");
  const type = types.find((t) => /Event$/.test(t));
  const text = (value: unknown) =>
    typeof value === "string" ? decodeHtml(value).trim() : "";
  const name = text(node.name);
  const startDate = text(node.startDate);
  if (!type || !name || !startDate) return null;
  const location = node.location as Record<string, unknown> | undefined;
  return {
    type,
    name,
    description: text(node.description),
    startDate,
    endDate: text(node.endDate) || null,
    locationName: text(location?.name) || null,
    locality:
      text(
        (location?.address as Record<string, unknown> | undefined)
          ?.addressLocality,
      ) || undefined,
    offerUrl:
      text(
        ([node.offers].flat()[0] as Record<string, unknown> | undefined)?.url,
      ) || undefined,
  };
}

/** The day in Stockholm (YYYY-MM-DD) of a schema.org date or date-time. */
export function stockholmDay(value: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  // Midnight UTC is how some sites write a plain date.
  if (/^\d{4}-\d{2}-\d{2}T00:00(:00(\.0+)?)?Z$/.test(value))
    return value.slice(0, 10);
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : stockholmToday(new Date(time));
}
