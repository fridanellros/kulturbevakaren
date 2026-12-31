// @vitest-environment node
import { eq } from "drizzle-orm";
import {
  DEFAULT_INTERESTS,
  PERSON_TEMPLATE,
} from "@/lib/events/default-profile";
import { events, people, personEvents, users } from "@/lib/db/schema";
import { upsertEvents } from "@/lib/events/store";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { updateMatches } from "./matches";
import { setSwitchedOff } from "@/lib/sources/account-sources";
import { createPerson, listPeople } from "./people";
import { getPersonEvents, markEventsViewed, setSaved } from "./person-events";

const db = setupTestDb();

const now = new Date("2027-01-05T09:00:00Z");
const later = new Date("2027-01-08T09:00:00Z");

let personId: number;

beforeEach(async () => {
  await db.insert(users).values([
    { id: "u1", name: "Anna", email: "anna@example.com" },
    { id: "u2", name: "Bo", email: "bo@example.com" },
  ]);
  personId = await createPerson(
    db,
    "u1",
    { name: "Liv", giftDate: null, ...PERSON_TEMPLATE },
    now,
  );
  await upsertEvents(
    db,
    [
      makeEvent({
        externalId: "landgren",
        title: "Nils Landgren Funk Unit",
        types: ["concert"],
        venueName: "Fasching",
        url: "https://example.com/landgren",
        startDate: "2027-01-20",
        endDate: "2027-01-20",
      }),
      makeEvent({
        externalId: "balett",
        title: "Barnens balett",
        types: ["dance"],
        venueName: "Operan",
        url: "https://example.com/balett",
        startDate: "2027-01-01",
        endDate: "2027-02-28",
        performances: [
          "2027-01-02T14:00:00+01:00",
          "2027-01-09T14:00:00+01:00",
        ],
      }),
      makeEvent({
        externalId: "utstallning",
        title: "Barnteater i stan",
        types: ["theatre"],
        startDate: "2026-12-01",
        endDate: "2027-03-01",
      }),
    ],
    now,
  );
  await updateMatches(db, now);
});

describe("getPersonEvents", () => {
  it("gives each card the event's ticket link", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          externalId: "landgren",
          title: "Nils Landgren Funk Unit",
          types: ["concert"],
          venueName: "Fasching",
          url: "https://example.com/landgren",
          ticketUrl: "https://www.nortic.se/ticket/event/1",
          startDate: "2027-01-20",
          endDate: "2027-01-20",
        }),
      ],
      now,
    );

    const view = await getPersonEvents(db, "u1", personId, now);
    expect(view?.follows[0]?.ticketUrl).toBe(
      "https://www.nortic.se/ticket/event/1",
    );
  });

  it("groups the person's events by why they match, soonest first, and what is already on after them", async () => {
    expect(await getPersonEvents(db, "u1", personId, now)).toEqual({
      person: { id: personId, name: "Liv" },
      search: {
        lookingFor: ["barnteater", "balett"],
        age: "",
        when: "",
        avoid: [],
      },
      follows: [
        {
          eventId: 1,
          title: "Nils Landgren Funk Unit",
          venueName: "Fasching",
          url: "https://example.com/landgren",
          ticketUrl: null,
          date: "2027-01-20",
          isNew: true,
          why: "Följer Nils Landgren",
          oneLiner: null,
          textBy: null,
          saved: false,
          until: null,
          ongoing: false,
        },
      ],
      interests: [
        // The next performance, not the first.
        expect.objectContaining({
          title: "Barnens balett",
          date: "2027-01-09",
          why: "balett",
          until: null,
          ongoing: false,
        }),
        // Already on, without single performances: after the dated ones,
        // with its last day.
        expect.objectContaining({
          title: "Barnteater i stan",
          date: "2027-01-05",
          why: "barnteater",
          until: "2027-03-01",
          ongoing: true,
        }),
      ],
      elsewhere: [],
    });
  });

  it("gives a coming run its last day, and orders what is already on by when it ends", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          externalId: "kommer",
          title: "Barnteater på turné",
          types: ["theatre"],
          startDate: "2027-02-01",
          endDate: "2027-02-14",
        }),
        makeEvent({
          externalId: "slutar-snart",
          title: "Barnteater i parken",
          types: ["theatre"],
          startDate: "2026-11-01",
          endDate: "2027-01-31",
        }),
      ],
      now,
    );
    await updateMatches(db, now);

    const shown = await getPersonEvents(db, "u1", personId, now);

    expect(
      shown?.interests.map(({ title, date, until, ongoing }) => ({
        title,
        date,
        until,
        ongoing,
      })),
    ).toEqual([
      {
        title: "Barnens balett",
        date: "2027-01-09",
        until: null,
        ongoing: false,
      },
      {
        title: "Barnteater på turné",
        date: "2027-02-01",
        until: "2027-02-14",
        ongoing: false,
      },
      {
        title: "Barnteater i parken",
        date: "2027-01-05",
        until: "2027-01-31",
        ongoing: true,
      },
      {
        title: "Barnteater i stan",
        date: "2027-01-05",
        until: "2027-03-01",
        ongoing: true,
      },
    ]);
  });

  it("shows follows from outside the person's region on their own, with the city, when the person wants them", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          externalId: "malmo",
          title: "Nils Landgren i Malmö",
          types: ["concert"],
          city: "Malmö",
          region: "sverige",
          startDate: "2027-02-10",
          endDate: "2027-02-10",
        }),
      ],
      now,
    );
    await updateMatches(db, now);
    const before = await getPersonEvents(db, "u1", personId, now);

    await db
      .update(people)
      .set({ followsElsewhere: true })
      .where(eq(people.id, personId));
    await updateMatches(db, now);
    const after = await getPersonEvents(db, "u1", personId, now);

    expect(before?.elsewhere).toEqual([]);
    expect(after?.follows.map(({ title }) => title)).toEqual([
      "Nils Landgren Funk Unit",
    ]);
    expect(after?.elsewhere).toEqual([
      expect.objectContaining({
        title: "Nils Landgren i Malmö",
        why: "Följer Nils Landgren, i Malmö",
      }),
    ]);
  });

  it("shows the last performance, not today, when every listed one has been", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          externalId: "passerad",
          title: "Barnens balett i höst",
          types: ["dance"],
          startDate: "2026-12-01",
          endDate: "2027-01-31",
          performances: ["2026-12-20T14:00:00+01:00"],
        }),
      ],
      now,
    );
    await updateMatches(db, now);

    const shown = await getPersonEvents(db, "u1", personId, now);

    expect(
      shown?.interests.find((card) => card.title === "Barnens balett i höst"),
    ).toMatchObject({ date: "2026-12-20", ongoing: false });
  });

  it("marks a follow match when the person is younger than the age limit, and drops the interest match", async () => {
    await db
      .update(people)
      .set({ birthYear: 2016 })
      .where(eq(people.id, personId));
    await db
      .update(events)
      .set({ minAge: 18 })
      .where(eq(events.title, "Nils Landgren Funk Unit"));
    await db
      .update(events)
      .set({ minAge: 13 })
      .where(eq(events.title, "Barnens balett"));
    await updateMatches(db, now);

    const shown = await getPersonEvents(db, "u1", personId, now);

    expect(shown?.follows.map(({ why }) => why)).toEqual([
      "Följer Nils Landgren (från 18 år)",
    ]);
    expect(shown?.interests.map(({ title }) => title)).toEqual([
      "Barnteater i stan",
    ]);
  });

  it("says what the search is based on: the interests without the types said no to, and the reading", async () => {
    await db
      .update(people)
      .set({
        interests: DEFAULT_INTERESTS,
        reading: {
          by: "model",
          avoid: ["skräck"],
          skipTypes: ["theatre"],
          age: "8–12 år",
          when: "",
        },
      })
      .where(eq(people.id, personId));

    expect((await getPersonEvents(db, "u1", personId, now))?.search).toEqual({
      lookingFor: ["balett"],
      age: "8–12 år",
      when: "",
      avoid: ["skräck"],
    });
  });

  it("shows the one-liner, and whose text it was adapted from when their licence asks for credit", async () => {
    await db
      .update(events)
      .set({ source: "fasching", oneLiner: "Funk med trombon." })
      .where(eq(events.externalId, "landgren"));
    await db
      .update(events)
      .set({ oneLiner: "Dans för barn." })
      .where(eq(events.externalId, "balett"));

    const view = await getPersonEvents(db, "u1", personId, now);

    expect(view?.follows[0]).toMatchObject({
      oneLiner: "Funk med trombon.",
      textBy: null,
    });
    expect(
      view?.interests.find((card) => card.title === "Barnens balett"),
    ).toMatchObject({
      oneLiner: "Dans för barn.",
      textBy: "Stockholm Business Region AB (Visit Stockholm)",
    });
    expect(
      view?.interests.find((card) => card.title === "Barnteater i stan"),
    ).toMatchObject({ oneLiner: null, textBy: null });
  });

  it("leaves out events from sources the account has switched off, in the view and the count", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          source: "fasching",
          externalId: "f",
          title: "Nils Landgren på Fasching",
          startDate: "2027-01-22",
          endDate: "2027-01-22",
        }),
      ],
      now,
    );
    await updateMatches(db, now);
    const titles = async () =>
      (await getPersonEvents(db, "u1", personId, now))?.follows.map(
        (card) => card.title,
      );
    expect(await titles()).toContain("Nils Landgren på Fasching");
    expect((await listPeople(db, "u1", now))[0]?.newEvents).toBe(4);

    await setSwitchedOff(db, "u1", ["fasching"]);

    expect(await titles()).not.toContain("Nils Landgren på Fasching");
    expect((await listPeople(db, "u1", now))[0]?.newEvents).toBe(3);
  });

  it("shows nothing of another user's person", async () => {
    expect(await getPersonEvents(db, "u2", personId, now)).toBeNull();
    expect(await getPersonEvents(db, "u1", 999, now)).toBeNull();
  });

  it("leaves out events that have ended", async () => {
    const view = await getPersonEvents(
      db,
      "u1",
      personId,
      new Date("2027-01-25T09:00:00Z"),
    );
    expect(view?.follows).toEqual([]);
  });
});

describe("setSaved", () => {
  it("shows a night listed by the venue and a promoter once: the venue's page, a ticket link from either, starred if either is", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          source: "united-stage",
          externalId: "landgren-turne/stockholm-fasching",
          title: "Nils Landgren Vinterturné 2027",
          types: ["concert"],
          venueName: "Fasching",
          url: "https://example.com/turne",
          ticketUrl: "https://www.nortic.se/ticket/event/2",
          startDate: "2027-01-20",
          endDate: "2027-01-20",
        }),
      ],
      now,
    );
    await updateMatches(db, now);

    const view = await getPersonEvents(db, "u1", personId, now);
    expect(view?.follows).toHaveLength(1);
    const card = view!.follows[0]!;
    expect(card).toMatchObject({
      title: "Nils Landgren Funk Unit",
      url: "https://example.com/landgren",
      ticketUrl: "https://www.nortic.se/ticket/event/2",
    });

    // The star saves both listings, so it does not come back from the other.
    await setSaved(
      db,
      "u1",
      personId,
      [card.eventId, ...card.alsoEventIds!],
      true,
    );
    const saved = (await db.select().from(personEvents)).filter((m) => m.saved);
    expect(saved).toHaveLength(2);
    expect(
      (await getPersonEvents(db, "u1", personId, now))?.follows[0]?.saved,
    ).toBe(true);
  });

  it("does not count a night as new when another source lists what was already seen", async () => {
    await markEventsViewed(db, "u1", personId, now);
    await upsertEvents(
      db,
      [
        makeEvent({
          source: "united-stage",
          externalId: "landgren-turne/stockholm-fasching",
          title: "Nils Landgren Vinterturné 2027",
          types: ["concert"],
          venueName: "Fasching",
          startDate: "2027-01-20",
          endDate: "2027-01-20",
        }),
      ],
      later,
    );
    await updateMatches(db, later);

    const [liv] = await listPeople(db, "u1", later);
    expect(liv?.newEvents).toBe(0);
    const view = await getPersonEvents(db, "u1", personId, later);
    expect(view?.follows.map((c) => c.isNew)).toEqual([false]);
  });

  it("saves and unsaves an event for the person's own user only", async () => {
    expect(await setSaved(db, "u2", personId, 1, true)).toBe(false);
    expect(await setSaved(db, "u1", personId, 1, true)).toBe(true);

    const saved = async () =>
      (await db.select().from(personEvents))
        .filter((match) => match.saved)
        .map((match) => match.eventId);
    expect(await saved()).toEqual([1]);

    await setSaved(db, "u1", personId, 1, false);
    expect(await saved()).toEqual([]);
  });
});

describe("new events", () => {
  it("counts every match as new until the events are viewed, then only newer ones", async () => {
    const count = async () => (await listPeople(db, "u1", now))[0]?.newEvents;
    expect(await count()).toBe(3);

    await markEventsViewed(db, "u2", personId, now);
    expect(await count()).toBe(3);

    await markEventsViewed(db, "u1", personId, now);
    expect(await count()).toBe(0);

    await upsertEvents(
      db,
      [
        makeEvent({
          externalId: "ny",
          title: "Nils Landgren igen",
          endDate: "2027-02-01",
        }),
      ],
      later,
    );
    await updateMatches(db, later);
    expect(await count()).toBe(1);
  });

  it("keeps as new what was new at the latest visit with news, until a fetch brings more", async () => {
    const newTitles = async (at: Date) => {
      const view = await getPersonEvents(db, "u1", personId, at);
      return [
        ...(view?.follows ?? []),
        ...(view?.interests ?? []),
        ...(view?.elsewhere ?? []),
      ]
        .filter((card) => card.isNew)
        .map((card) => card.title)
        .sort();
    };
    const everything = await newTitles(now);
    // The first visit: everything is new, and stays so on the next visits.
    expect(everything).toHaveLength(3);
    await markEventsViewed(db, "u1", personId, now);
    expect(await newTitles(now)).toEqual(everything);
    await markEventsViewed(db, "u1", personId, now);
    expect(await newTitles(now)).toEqual(everything);

    // A fetch brings one more: now only that one, also after the visit.
    await upsertEvents(
      db,
      [
        makeEvent({
          externalId: "ny",
          title: "Nils Landgren igen",
          endDate: "2027-02-01",
        }),
      ],
      later,
    );
    await updateMatches(db, later);
    expect(await newTitles(later)).toEqual(["Nils Landgren igen"]);
    await markEventsViewed(db, "u1", personId, later);
    expect(await newTitles(later)).toEqual(["Nils Landgren igen"]);
  });
});
