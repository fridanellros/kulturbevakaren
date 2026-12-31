// @vitest-environment node
import { people, personEvents, users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { interestsFor } from "./free-text";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { upsertEvents } from "@/lib/events/store";
import { makeEvent } from "@/test/factories";
import { updateMatches } from "./matches";
import { setupTestDb } from "@/test/db";
import { fakeModel, JAZZ_ANSWER } from "@/test/fake-model";
import { createPerson } from "./people";
import {
  deletePerson,
  getPersonSettings,
  parsePersonSettings,
  updatePersonSettings,
} from "./settings";

const db = setupTestDb();

const now = new Date("2027-01-05T09:00:00Z");

const valid = {
  name: "Liv",
  freeText: "jazz",
  follows: ["Nils Landgren"],
  birthYear: null,
  followsElsewhere: false,
  region: "stockholm",
};

describe("parsePersonSettings", () => {
  it("cleans the follows", () => {
    expect(
      parsePersonSettings(
        {
          ...valid,
          follows: [" Cirkus Cirkör ", "", "cirkus cirkör", "Nils Landgren"],
          birthYear: null,
          followsElsewhere: false,
          region: "stockholm",
        },
        now,
      ),
    ).toEqual({
      ok: true,
      settings: {
        name: "Liv",
        giftDate: null,
        freeText: "jazz",
        follows: ["Cirkus Cirkör", "Nils Landgren"],
        birthYear: null,
        followsElsewhere: false,
        region: "stockholm",
      },
    });
  });

  it("checks the same fields as a new person, and the follows' length", () => {
    expect(
      parsePersonSettings(
        { ...valid, name: "", follows: ["x".repeat(101)] },
        now,
      ),
    ).toEqual({
      ok: false,
      errors: {
        name: "Skriv ett namn.",
        follows: "Högst 100 tecken per namn.",
      },
    });
  });
});

describe("getPersonSettings and updatePersonSettings", () => {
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
  });

  it("reads the settings of the user's own person only", async () => {
    expect(await getPersonSettings(db, "u1", personId)).toEqual({
      id: personId,
      name: "Liv",
      giftDate: null,
      ...PERSON_TEMPLATE,
      interests: interestsFor(PERSON_TEMPLATE.freeText),
      reading: { by: "rules", avoid: [], age: "", when: "" },
      followAliases: {},
      isSelf: false,
    });
    expect(await getPersonSettings(db, "u2", personId)).toBeNull();
  });

  it("saves a birth year", async () => {
    await updatePersonSettings(
      db,
      "u1",
      personId,
      {
        name: "Liv",
        giftDate: null,
        freeText: "",
        follows: [],
        birthYear: 2016,
        followsElsewhere: false,
        region: "stockholm",
      },
      new Date("2027-01-06T09:00:00Z"),
    );

    const [row] = await db.select().from(people);
    expect(row?.birthYear).toBe(2016);
  });

  it("saves the home region, and gives it back", async () => {
    await updatePersonSettings(
      db,
      "u1",
      personId,
      {
        name: "Liv",
        giftDate: null,
        freeText: "",
        follows: [],
        birthYear: null,
        followsElsewhere: false,
        region: "goteborg",
      },
      new Date("2027-01-06T09:00:00Z"),
    );

    expect(await getPersonSettings(db, "u1", personId)).toMatchObject({
      region: "goteborg",
    });
  });

  it("saves the settings, with interests read from the free text", async () => {
    const later = new Date("2027-01-06T09:00:00Z");
    expect(
      await updatePersonSettings(
        db,
        "u1",
        personId,
        {
          name: "Liv",
          giftDate: "2027-03-14",
          freeText: "jazz, stora band",
          follows: ["Cirkus Cirkör"],
          birthYear: null,
          followsElsewhere: false,
          region: "stockholm",
        },
        later,
      ),
    ).toBe(true);

    const [row] = await db.select().from(people);
    expect(row).toMatchObject({
      giftDate: "2027-03-14",
      follows: ["Cirkus Cirkör"],
      birthYear: null,
      followsElsewhere: false,
      region: "stockholm",
      updatedAt: later,
    });
    expect(row?.interests.map((interest) => interest.label)).toEqual([
      "jazz",
      "stora band",
    ]);
  });

  it("reads a changed free text with the language model", async () => {
    const { model, prompts } = fakeModel(JAZZ_ANSWER);
    const settings = {
      ...valid,
      giftDate: null,
      types: ["concert" as const],
      freeText: "Storband och jazz, gärna helger. Inget läskigt.",
    };

    await updatePersonSettings(db, "u1", personId, settings, now, model);

    const [row] = await db.select().from(people);
    // The follows' spellings are asked for too (a task of their own).
    expect(prompts).toContain(settings.freeText);
    expect(row?.interests).toEqual(JAZZ_ANSWER.interests);
    expect(row?.reading).toMatchObject({ by: "model", avoid: ["skräck"] });
  });

  it("keeps the model's reading when the free text is the same, without asking again", async () => {
    const settings = {
      ...valid,
      giftDate: null,
      types: ["concert" as const],
      freeText: "Storband och jazz",
    };
    await updatePersonSettings(
      db,
      "u1",
      personId,
      settings,
      now,
      fakeModel(JAZZ_ANSWER).model,
    );
    const again = fakeModel(new Error("should not be asked"));

    await updatePersonSettings(
      db,
      "u1",
      personId,
      { ...settings, follows: [] },
      now,
      again.model,
    );

    const [row] = await db.select().from(people);
    expect(again.prompts).toEqual([]);
    expect(row?.follows).toEqual([]);
    expect(row?.interests).toEqual(JAZZ_ANSWER.interests);
    expect(row?.reading?.by).toBe("model");
  });

  it("reads other spellings of the follows with the model, and keeps them; a removed one stays removed", async () => {
    const { model, prompts } = fakeModel((prompt) =>
      prompt === "Joakim Berg"
        ? {
            names: [
              { name: "Joakim Berg", also: ["Jocke Berg", "Joakim Berg Jr"] },
            ],
          }
        : JAZZ_ANSWER,
    );
    const settings = {
      ...valid,
      giftDate: null,
      freeText: "jazz",
      follows: ["Joakim Berg"],
    };

    await updatePersonSettings(db, "u1", personId, settings, now, model);
    expect(
      (await getPersonSettings(db, "u1", personId))?.followAliases,
    ).toEqual({
      "Joakim Berg": ["Jocke Berg", "Joakim Berg Jr"],
    });

    // The form sends what is left after one was removed.
    await updatePersonSettings(db, "u1", personId, settings, now, model, {
      aliases: JSON.stringify({ "Joakim Berg": ["Jocke Berg"] }),
    });
    expect(
      (await getPersonSettings(db, "u1", personId))?.followAliases,
    ).toEqual({
      "Joakim Berg": ["Jocke Berg"],
    });
    expect(prompts.filter((p) => p === "Joakim Berg")).toHaveLength(1);
  });

  it("asks the model again when the text was last read without it", async () => {
    const settings = {
      ...valid,
      giftDate: null,
      types: ["concert" as const],
      freeText: "Storband och jazz",
    };
    await updatePersonSettings(db, "u1", personId, settings, now);
    const { model, prompts } = fakeModel(JAZZ_ANSWER);

    await updatePersonSettings(db, "u1", personId, settings, now, model);

    const [row] = await db.select().from(people);
    // The follows' spellings are asked for too (a task of their own).
    expect(prompts).toContain("Storband och jazz");
    expect(row?.reading?.by).toBe("model");
  });

  it("has no interests when the free text is emptied", async () => {
    await updatePersonSettings(
      db,
      "u1",
      personId,
      { ...valid, giftDate: null, freeText: "" },
      now,
    );

    const [row] = await db.select().from(people);
    expect(row?.interests).toEqual([]);
  });

  it("changes nothing for another user", async () => {
    expect(
      await updatePersonSettings(
        db,
        "u2",
        personId,
        { ...valid, giftDate: null },
        now,
      ),
    ).toBe(false);
    const [row] = await db.select().from(people);
    expect(row?.follows).toEqual(["Nils Landgren"]);
  });

  it("deletes the user's own person, with their matches", async () => {
    await upsertEvents(
      db,
      [makeEvent({ title: "Nils Landgren", endDate: "2099-01-01" })],
      now,
    );
    await updateMatches(db, now);

    expect(await deletePerson(db, "u2", personId)).toBe(false);
    expect(await db.select().from(people)).toHaveLength(1);

    expect(await deletePerson(db, "u1", personId)).toBe(true);
    expect(await db.select().from(people)).toEqual([]);
    expect(await db.select().from(personEvents)).toEqual([]);
  });

  it("never deletes the user's own person, which would only come back", async () => {
    await db
      .update(people)
      .set({ isSelf: true })
      .where(eq(people.id, personId));

    expect(await deletePerson(db, "u1", personId)).toBe(false);
    expect(await db.select().from(people)).toHaveLength(1);
  });

  it("says which person is the user's own", async () => {
    expect((await getPersonSettings(db, "u1", personId))?.isSelf).toBe(false);
  });
});
