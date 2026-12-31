// @vitest-environment node
import { eq } from "drizzle-orm";
import { interestsFor } from "./free-text";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { events, people, personEvents, users } from "@/lib/db/schema";
import { criteriaFingerprint, defaultProfile } from "@/lib/events/criteria";
import { upsertEvents } from "@/lib/events/store";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import {
  combineCriteria,
  criteriaForEveryone,
  personCriteria,
  updateMatches,
} from "./matches";
import { createPerson } from "./people";

const db = setupTestDb();

const now = new Date("2027-01-05T09:00:00Z");
const later = new Date("2027-01-06T09:00:00Z");

const profile = {
  follows: ["Nils Landgren"],
  interests: [
    { label: "barnteater", types: ["theatre" as const], words: ["barn"] },
    { label: "balett", types: ["dance" as const], words: ["balett"] },
  ],
  giftDate: null,
};

describe("personCriteria", () => {
  it("leaves out of the interests the types the person said no to, but keeps every follow", () => {
    const reading = {
      by: "model" as const,
      avoid: [],
      skipTypes: ["theatre" as const],
      age: "",
      when: "",
    };
    expect(personCriteria({ ...profile, reading }, now)).toEqual({
      follows: ["Nils Landgren"],
      interests: [{ label: "balett", types: ["dance"], words: ["balett"] }],
      from: "2027-01-05",
      avoid: [],
    });
  });

  it("searches in the person's region, with their follows from elsewhere when they want them", () => {
    expect(
      personCriteria(
        { ...profile, region: "stockholm", followsElsewhere: true },
        now,
      ),
    ).toMatchObject({ region: "stockholm", elsewhere: true });
  });

  it("avoids what the reading of the free text says the person avoids", () => {
    expect(
      personCriteria(
        {
          ...profile,
          reading: { by: "model", avoid: ["skräck"], age: "", when: "" },
        },
        now,
      ).avoid,
    ).toEqual(["skräck"]);
  });

  it("starts from the gift date when it is later than today", () => {
    expect(
      personCriteria({ ...profile, giftDate: "2027-03-14" }, now).from,
    ).toBe("2027-03-14");
    expect(
      personCriteria({ ...profile, giftDate: "2027-01-01" }, now).from,
    ).toBe("2027-01-05");
  });
});

describe("combineCriteria", () => {
  it("uses the default profile while there are no people", () => {
    expect(combineCriteria([], now)).toEqual(defaultProfile(now));
  });

  it("searches for what anyone wants, once each, from today", () => {
    const one = personCriteria({ ...profile, giftDate: "2027-03-14" }, now);
    const two = {
      ...one,
      follows: ["Nils Landgren", "Cirkus Cirkör"],
      interests: [{ label: "jazz", types: ["concert" as const], words: [] }],
    };

    expect(combineCriteria([one, two], now)).toEqual({
      follows: ["Nils Landgren", "Cirkus Cirkör"],
      interests: [...one.interests, ...two.interests],
      from: "2027-01-05",
    });
  });

  it("avoids nothing: what one person avoids, another may want", () => {
    const one = personCriteria(
      {
        ...profile,
        reading: { by: "model", avoid: ["skräck"], age: "", when: "" },
      },
      now,
    );

    expect(combineCriteria([one], now).avoid).toBeUndefined();
  });

  it("gives people made from the default profile the default's search", () => {
    const { follows, interests } = defaultProfile(now);
    const combined = combineCriteria(
      [personCriteria({ follows, interests, giftDate: null }, now)],
      now,
    );
    // So a source may still read only what is new after the first person.
    expect(criteriaFingerprint(combined)).toBe(
      criteriaFingerprint(defaultProfile(now)),
    );
  });
});

describe("criteriaForEveryone and updateMatches", () => {
  let personId: number;

  beforeEach(async () => {
    await db
      .insert(users)
      .values({ id: "u1", name: "Anna", email: "anna@example.com" });
    personId = await createPerson(
      db,
      "u1",
      { name: "Liv", giftDate: null, ...PERSON_TEMPLATE },
      now,
    );
    await upsertEvents(
      db,
      [
        makeEvent({ externalId: "a", title: "Nils Landgren Funk Unit" }),
        makeEvent({
          externalId: "b",
          title: "Barnens balett",
          types: ["dance"],
        }),
        makeEvent({ externalId: "c", title: "En pjäs för vuxna" }),
      ],
      now,
    );
  });

  const stored = () =>
    db
      .select()
      .from(personEvents)
      .where(eq(personEvents.personId, personId))
      .orderBy(personEvents.eventId);

  it("searches with everyone's criteria", async () => {
    // The person started from the template: its follows, and its text read by commas.
    expect(await criteriaForEveryone(db, now)).toEqual({
      ...defaultProfile(now),
      interests: interestsFor(PERSON_TEMPLATE.freeText),
    });
  });

  it("stores each matching event with its reasons and when it was first seen", async () => {
    await updateMatches(db, now);

    expect(await stored()).toEqual([
      {
        personId,
        eventId: 1,
        reasons: [{ kind: "follows", label: "Nils Landgren" }],
        firstSeenAt: now,
        saved: false,
      },
      {
        personId,
        eventId: 2,
        reasons: [{ kind: "interest", label: "balett" }],
        firstSeenAt: now,
        saved: false,
      },
    ]);
  });

  it("matches by the types read from the text, when there are any", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({
          externalId: "k",
          title: "Balett i Kungsbacka",
          types: ["dance", "theatre"],
          typesFromText: true,
        }),
      ],
      now,
    );
    await db
      .update(people)
      .set({
        interests: [{ label: "balett", types: ["dance"], words: ["balett"] }],
      })
      .where(eq(people.id, personId));
    await updateMatches(db, now);
    expect((await stored()).map((match) => match.eventId)).toContain(4);

    await db
      .update(events)
      .set({ readTypes: ["concert"] })
      .where(eq(events.externalId, "k"));
    await updateMatches(db, now);
    expect((await stored()).map((match) => match.eventId)).not.toContain(4);
  });

  it("matches another spelling of a follow, under the name followed", async () => {
    await upsertEvents(
      db,
      [makeEvent({ externalId: "jb", title: "Jocke Berg solo" })],
      now,
    );
    await db
      .update(people)
      .set({
        follows: ["Joakim Berg"],
        followAliases: { "Joakim Berg": ["Jocke Berg"] },
      })
      .where(eq(people.id, personId));

    await updateMatches(db, now);

    expect(await stored()).toContainEqual(
      expect.objectContaining({
        reasons: [{ kind: "follows", label: "Joakim Berg" }],
      }),
    );
  });

  it("matches a follow among the names read from an event's text", async () => {
    await upsertEvents(
      db,
      [makeEvent({ externalId: "ny", title: "Nyårskonsert" })],
      now,
    );
    await db
      .update(events)
      .set({ names: ["Nils Landgren Funk Unit"] })
      .where(eq(events.externalId, "ny"));

    await updateMatches(db, now);

    expect(await stored()).toContainEqual(
      expect.objectContaining({
        reasons: [{ kind: "follows", label: "Nils Landgren" }],
      }),
    );
  });

  it("keeps when a match was first seen and whether it is saved", async () => {
    await updateMatches(db, now);
    await db
      .update(personEvents)
      .set({ saved: true })
      .where(eq(personEvents.eventId, 1));

    await updateMatches(db, later);

    expect(
      (await stored()).map(({ firstSeenAt, saved }) => ({
        firstSeenAt,
        saved,
      })),
    ).toEqual([
      { firstSeenAt: now, saved: true },
      { firstSeenAt: now, saved: false },
    ]);
  });

  it("removes a match the person no longer wants, unless it is saved", async () => {
    await updateMatches(db, now);
    await db
      .update(personEvents)
      .set({ saved: true })
      .where(eq(personEvents.eventId, 1));
    // Nothing followed and no interests: nothing matches any more.
    await db
      .update(people)
      .set({ follows: [], interests: [] })
      .where(eq(people.id, personId));
    await updateMatches(db, later);

    expect((await stored()).map((match) => match.eventId)).toEqual([1]);
  });

  it("can update one person alone", async () => {
    const other = await createPerson(
      db,
      "u1",
      { name: "Tilda", giftDate: null, ...PERSON_TEMPLATE },
      now,
    );

    await updateMatches(db, now, { personId: other });

    expect(await stored()).toEqual([]);
    expect(
      await db
        .select()
        .from(personEvents)
        .where(eq(personEvents.personId, other)),
    ).toHaveLength(2);
  });
});
