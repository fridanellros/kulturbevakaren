import { z } from "zod";
import type { CulturalEvent, EventType } from "@/lib/events/types";
import { isTicketSeller } from "../tickets";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// Only the Swedish texts are used; the English ones may be missing.
const texts = z.object({ sv: z.string() });

/** The parts of a Visit Stockholm events page that we use. Other fields are dropped. */
const eventsPageSchema = z.object({
  next: z.number().int().nullable(),
  results: z.array(
    z.object({
      id: z.string(),
      title: texts,
      description: texts,
      venue_name: z.string().nullable(),
      city: z.string().nullable(),
      start_date: isoDate,
      end_date: isoDate,
      external_website_url: z.string().nullable(),
      /** The event's name in Visit Stockholm's own page address. */
      url: z.string(),
    }),
  ),
});

export interface EventsPage {
  events: CulturalEvent[];
  nextPage: number | null;
}

/** Turns one raw page from the events API into our own events, tagged with `types`. */
export function parseEventsPage(json: unknown, types: EventType[]): EventsPage {
  const result = eventsPageSchema.safeParse(json);
  if (!result.success) {
    throw new Error(
      `Visit Stockholm: unexpected response: ${z.prettifyError(result.error)}`,
    );
  }

  return {
    nextPage: result.data.next,
    events: result.data.results.map((event) => ({
      source: "visit-stockholm",
      externalId: event.id,
      title: event.title.sv,
      description: event.description.sv,
      sourceText: event.description.sv,
      venueName: event.venue_name,
      city: event.city,
      startDate: event.start_date,
      endDate: event.end_date,
      // A ticket shop says little about the event: Visit Stockholm's own
      // page (in English) does, and links on to the organiser.
      ...(event.external_website_url &&
      isTicketSeller(event.external_website_url)
        ? {
            url: `https://www.visitstockholm.com/events/${event.url}/next/`,
            ticketUrl: event.external_website_url,
          }
        : { url: event.external_website_url }),
      types,
      performances: [],
    })),
  };
}
