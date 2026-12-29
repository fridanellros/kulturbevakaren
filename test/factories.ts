import type { CulturalEvent } from "@/lib/events/types";

/** A made-up event for tests; override what the test is about. */
export function makeEvent(
  overrides: Partial<CulturalEvent> = {},
): CulturalEvent {
  return {
    source: "visit-stockholm",
    externalId: "event-1",
    title: "En pjäs",
    description: "Om en pjäs.",
    venueName: "En scen",
    city: "Stockholm",
    startDate: "2027-01-10",
    endDate: "2027-01-12",
    url: "https://example.com/pjas",
    types: ["theatre"],
    performances: [],
    ...overrides,
  };
}
