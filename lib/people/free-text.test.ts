import { EVENT_TYPES } from "@/lib/events/types";
import { fakeModel } from "@/test/fake-model";
import { interestsFromFreeText, readFreeText } from "./free-text";

describe("interestsFromFreeText", () => {
  it("makes an interest of each phrase between commas or lines, of any type", () => {
    expect(interestsFromFreeText(" jazz, Svansjön\nstora band ")).toEqual([
      { label: "jazz", types: [...EVENT_TYPES], words: ["jazz"] },
      { label: "Svansjön", types: [...EVENT_TYPES], words: ["Svansjön"] },
      { label: "stora band", types: [...EVENT_TYPES], words: ["stora band"] },
    ]);
  });

  it("skips empty phrases and repeats", () => {
    expect(
      interestsFromFreeText("jazz,, Jazz ,\n").map((i) => i.label),
    ).toEqual(["jazz"]);
  });

  it("gives nothing for empty text", () => {
    expect(interestsFromFreeText("  \n ")).toEqual([]);
  });
});

const answer = {
  interests: [
    {
      label: " storband och jazz ",
      types: ["concert"],
      words: ["storband", " Big Band ", "big band", "jz", ""],
    },
  ],
  avoid: [" skräck ", "x"],
  skipTypes: [],
  age: " ",
  when: " helger ",
};

describe("readFreeText", () => {
  it("asks the model and keeps its interests, avoids, age and when, tidied", async () => {
    const { model, prompts } = fakeModel(answer);

    expect(
      await readFreeText(
        "Storband och jazz, gärna helger. Inget läskigt.",
        model,
      ),
    ).toEqual({
      interests: [
        {
          label: "storband och jazz",
          types: ["concert"],
          words: ["storband", "Big Band"],
        },
      ],
      reading: {
        by: "model",
        avoid: ["skräck"],
        skipTypes: [],
        age: "",
        when: "helger",
      },
    });
    expect(prompts).toEqual([
      "Storband och jazz, gärna helger. Inget läskigt.",
    ]);
  });

  it("drops interests without a label or a type", async () => {
    const { model } = fakeModel({
      ...answer,
      interests: [
        ...answer.interests,
        { label: " ", types: ["concert"], words: ["jazz"] },
        { label: "något", types: [], words: ["något"] },
      ],
    });

    const { interests } = await readFreeText("jazz", model);

    expect(interests.map((interest) => interest.label)).toEqual([
      "storband och jazz",
    ]);
  });

  it("drops an interest whose words were all too short, so it does not match every event of its types", async () => {
    const { model } = fakeModel({
      ...answer,
      interests: [
        ...answer.interests,
        { label: "DJ", types: ["concert"], words: ["dj", "DJ"] },
        { label: "opera", types: ["opera"], words: [] },
      ],
    });

    const { interests } = await readFreeText("jazz, DJ, opera", model);

    expect(interests.map((interest) => interest.label)).toEqual([
      "storband och jazz",
      "opera",
    ]);
  });

  it("leaves out the types the text says no to, and an interest left with none", async () => {
    const { model } = fakeModel({
      ...answer,
      interests: [
        { label: "scen", types: ["theatre", "dance"], words: [] },
        { label: "pjäser", types: ["theatre"], words: ["pjäs"] },
      ],
      skipTypes: ["theatre"],
    });

    const { interests, reading } = await readFreeText(
      "Gärna scen, men ingen teater",
      model,
    );

    expect(interests).toEqual([{ label: "scen", types: ["dance"], words: [] }]);
    expect(reading.skipTypes).toEqual(["theatre"]);
  });

  it("drops words that only name a type, so the interest covers every event of it", async () => {
    const { model } = fakeModel({
      ...answer,
      interests: [
        { label: "film och bio", types: ["film"], words: ["film", "Bio"] },
        {
          label: "dansteater",
          types: ["dance"],
          words: ["dans", "dansteater"],
        },
      ],
    });

    const { interests } = await readFreeText("film och bio, dansteater", model);

    expect(interests).toEqual([
      { label: "film och bio", types: ["film"], words: [] },
      { label: "dansteater", types: ["dance"], words: ["dansteater"] },
    ]);
  });

  it("gives no interests when the text only says what to avoid, and keeps the avoids", async () => {
    const { model } = fakeModel({ ...answer, interests: [] });

    expect(await readFreeText("Inget läskigt", model)).toEqual({
      interests: [],
      reading: {
        by: "model",
        avoid: ["skräck"],
        skipTypes: [],
        age: "",
        when: "helger",
      },
    });
  });

  it("gives no interests for empty text, without asking the model", async () => {
    const { model, prompts } = fakeModel(answer);

    expect(await readFreeText("  ", model)).toEqual({
      interests: [],
      reading: { by: "empty", avoid: [], age: "", when: "" },
    });
    expect(prompts).toEqual([]);
  });

  it("reads the text by its commas when the model fails", async () => {
    const { model } = fakeModel(new Error("timed out"));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await readFreeText("jazz, opera", model)).toEqual({
      interests: interestsFromFreeText("jazz, opera"),
      reading: { by: "rules", avoid: [], age: "", when: "" },
    });
  });

  it("reads the text by its commas when there is no model", async () => {
    expect(await readFreeText("jazz", null)).toEqual({
      interests: interestsFromFreeText("jazz"),
      reading: { by: "rules", avoid: [], age: "", when: "" },
    });
  });
});
