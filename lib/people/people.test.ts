// @vitest-environment node
import { people, users } from "@/lib/db/schema";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { EVENT_TYPES } from "@/lib/events/types";
import { setupTestDb } from "@/test/db";
import { fakeModel, JAZZ_ANSWER } from "@/test/fake-model";
import { createPerson, ensureSelf, listPeople, parseNewPerson } from "./people";

const db = setupTestDb();

const now = new Date("2026-12-30T09:00:00Z");

async function addUser(id: string) {
  await db.insert(users).values({ id, name: id, email: `${id}@example.com` });
}

describe("parseNewPerson", () => {
  it("accepts a name and free text, trimmed, without a gift date", () => {
    expect(
      parseNewPerson(
        { name: "  Mormor ", freeText: " Opera, gärna matiné. " },
        now,
      ),
    ).toEqual({
      ok: true,
      person: {
        name: "Mormor",
        giftDate: null,
        freeText: "Opera, gärna matiné.",
        follows: [],
        birthYear: null,
        followsElsewhere: false,
        region: "stockholm",
      },
    });
  });

  it("takes the follows trimmed and each once, whatever the case, and limits their length", () => {
    expect(
      parseNewPerson(
        {
          name: "Mormor",
          freeText: "",
          follows: [" Cirkus Cirkör ", "", "cirkus cirkör", "Nils Landgren"],
          birthYear: null,
          followsElsewhere: false,
          region: "stockholm",
        },
        now,
      ),
    ).toMatchObject({
      ok: true,
      person: { follows: ["Cirkus Cirkör", "Nils Landgren"] },
    });
    expect(
      parseNewPerson(
        { name: "Mormor", freeText: "", follows: ["x".repeat(101)] },
        now,
      ),
    ).toEqual({ ok: false, errors: { follows: "Högst 100 tecken per namn." } });
  });

  it("takes an optional birth year, and refuses one that is not a past year", () => {
    const fields = { name: "Liv", freeText: "" };
    expect(parseNewPerson(fields, now)).toMatchObject({
      person: { birthYear: null },
    });
    expect(
      parseNewPerson({ ...fields, birthYear: " 2016 " }, now),
    ).toMatchObject({ person: { birthYear: 2016 } });
    for (const birthYear of ["16", "2099", "år"])
      expect(parseNewPerson({ ...fields, birthYear }, now)).toEqual({
        ok: false,
        errors: { birthYear: "Skriv ett år, t.ex. 2016." },
      });
  });

  it("wants follows from outside the region only when the box is ticked", () => {
    const parsed = (followsElsewhere?: string) =>
      parseNewPerson({ name: "Mormor", followsElsewhere }, now);

    expect(parsed("on")).toMatchObject({
      person: { followsElsewhere: true },
    });
    expect(parsed()).toMatchObject({ person: { followsElsewhere: false } });
  });

  it("takes a home region, Stor-Stockholm when none is given, and refuses another", () => {
    const parsed = (region?: string) =>
      parseNewPerson({ name: "Mormor", region }, now);

    expect(parsed("goteborg")).toMatchObject({
      person: { region: "goteborg" },
    });
    expect(parsed()).toMatchObject({ person: { region: "stockholm" } });
    expect(parsed("sverige")).toEqual({
      ok: false,
      errors: { region: "Välj ett område." },
    });
  });

  it("keeps the gift date only when gift mode is on", () => {
    const fields = { name: "Mormor", giftDate: "2027-03-14", freeText: "" };
    expect(parseNewPerson(fields, now)).toMatchObject({
      person: { giftDate: null },
    });
    expect(parseNewPerson({ ...fields, gift: "on" }, now)).toMatchObject({
      person: { giftDate: "2027-03-14" },
    });
  });

  it("names every field that is wrong", () => {
    expect(
      parseNewPerson(
        { name: " ", gift: "on", giftDate: "", freeText: "x".repeat(2001) },
        now,
      ),
    ).toEqual({
      ok: false,
      errors: {
        name: "Skriv ett namn.",
        giftDate: "Välj ett datum.",
        freeText: "Högst 2000 tecken.",
      },
    });
    expect(parseNewPerson({ name: "x".repeat(61) }, now)).toEqual({
      ok: false,
      errors: { name: "Högst 60 tecken." },
    });
  });

  it("refuses a gift date that has passed, but allows today", () => {
    const gift = (giftDate: string) =>
      parseNewPerson({ name: "Mormor", gift: "on", giftDate }, now);
    expect(gift("2026-12-29")).toEqual({
      ok: false,
      errors: { giftDate: "Datumet har redan varit." },
    });
    expect(gift("2026-12-30")).toMatchObject({ ok: true });
    expect(gift("2027-02-30")).toEqual({
      ok: false,
      errors: { giftDate: "Välj ett datum." },
    });
  });
});

describe("createPerson and listPeople", () => {
  it("saves the follows it is given, and no interests for empty text, with every type", async () => {
    await addUser("u1");
    await createPerson(
      db,
      "u1",
      {
        name: "Mormor",
        giftDate: "2027-03-14",
        freeText: "",
        follows: ["Cirkus Cirkör"],
        birthYear: null,
        followsElsewhere: false,
        region: "stockholm",
      },
      now,
    );

    expect(await listPeople(db, "u1")).toEqual([
      {
        id: expect.any(Number),
        name: "Mormor",
        giftDate: "2027-03-14",
        freeText: "",
        follows: ["Cirkus Cirkör"],
        interests: [],
        // No interests to limit yet: those written later are not turned off.
        types: [...EVENT_TYPES],
        newEvents: 0,
        isSelf: false,
      },
    ]);
  });

  it("reads the free text as interests of any type without the language model", async () => {
    await addUser("u1");
    await createPerson(
      db,
      "u1",
      {
        name: "Jag",
        giftDate: null,
        freeText: "jazz, stora band",
        follows: [],
        birthYear: null,
        followsElsewhere: false,
        region: "stockholm",
      },
      now,
    );

    const [person] = await listPeople(db, "u1");
    expect(person?.follows).toEqual([]);
    expect(person?.interests).toEqual(["jazz", "stora band"]);
    expect(person?.types).toEqual([...EVENT_TYPES]);
    const [row] = await db.select().from(people);
    expect(row?.reading).toEqual({ by: "rules", avoid: [], age: "", when: "" });
  });

  it("reads the free text with the language model when there is one", async () => {
    await addUser("u1");
    const { model } = fakeModel(JAZZ_ANSWER);
    await createPerson(
      db,
      "u1",
      {
        name: "Jag",
        giftDate: null,
        freeText: "Storband och jazz, gärna helger. Inget läskigt.",
        follows: [],
        birthYear: null,
        followsElsewhere: false,
        region: "stockholm",
      },
      now,
      model,
    );

    const [row] = await db.select().from(people);
    expect(row?.interests).toEqual(JAZZ_ANSWER.interests);
    expect(row?.types).toEqual(["concert"]);
    expect(row?.reading).toEqual({
      by: "model",
      avoid: ["skräck"],
      skipTypes: [],
      age: "",
      when: "helger",
    });
  });

  it("lists only the signed-in user's people, oldest first", async () => {
    await addUser("u1");
    await addUser("u2");
    const person = { giftDate: null, ...PERSON_TEMPLATE };
    await createPerson(db, "u1", { ...person, name: "Jag" }, now);
    await createPerson(db, "u2", { ...person, name: "Någon annans" }, now);
    await createPerson(
      db,
      "u1",
      { ...person, name: "Liv" },
      new Date("2026-12-30T10:00:00Z"),
    );

    expect((await listPeople(db, "u1")).map((p) => p.name)).toEqual([
      "Jag",
      "Liv",
    ]);
    expect((await listPeople(db, "u2")).map((p) => p.name)).toEqual([
      "Någon annans",
    ]);
  });
});

describe("ensureSelf", () => {
  it("creates the user's own person once, with the template's follows but no interests, named by their first name", async () => {
    await db
      .insert(users)
      .values({ id: "u1", name: "Anna Andersson", email: "anna@example.com" });

    await ensureSelf(db, { id: "u1", name: "Anna Andersson" }, now);
    await ensureSelf(db, { id: "u1", name: "Anna Andersson" }, now);

    expect(await listPeople(db, "u1")).toEqual([
      expect.objectContaining({
        name: "Anna",
        isSelf: true,
        follows: PERSON_TEMPLATE.follows,
        // Not the template's barnteater: it would read the user as a child.
        freeText: "",
        interests: [],
      }),
    ]);
  });

  it("creates only one when two requests come at once", async () => {
    await addUser("u1");
    // Reading the free text takes a while, so both have looked for an own
    // person before either has saved one.
    const { model } = fakeModel(JAZZ_ANSWER);
    const slow = {
      ...model,
      ask: async (task: Parameters<typeof model.ask>[0]) => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        return model.ask(task);
      },
    } as typeof model;

    const created = await Promise.all([
      ensureSelf(db, { id: "u1", name: "Anna" }, now, slow),
      ensureSelf(db, { id: "u1", name: "Anna" }, now, slow),
    ]);

    expect(created.filter((id) => id !== null)).toHaveLength(1);
    expect(await listPeople(db, "u1")).toHaveLength(1);
  });

  it("names them Jag when Google gave no name", async () => {
    await addUser("u1");

    await ensureSelf(db, { id: "u1", name: " " }, now);

    expect((await listPeople(db, "u1"))[0]?.name).toBe("Jag");
  });

  it("keeps each user's own person apart, and lists it first", async () => {
    await addUser("u1");
    await addUser("u2");
    await createPerson(
      db,
      "u1",
      { name: "Mormor", giftDate: null, ...PERSON_TEMPLATE },
      now,
    );

    await ensureSelf(db, { id: "u1", name: "Anna" }, now);
    await ensureSelf(db, { id: "u2", name: "Bo" }, now);

    expect(
      (await listPeople(db, "u1")).map(({ name, isSelf }) => ({
        name,
        isSelf,
      })),
    ).toEqual([
      { name: "Anna", isSelf: true },
      { name: "Mormor", isSelf: false },
    ]);
    expect((await listPeople(db, "u2")).map(({ name }) => name)).toEqual([
      "Bo",
    ]);
  });
});
