import { fakeModel } from "@/test/fake-model";
import { keptAliases, readAliases } from "./aliases";

describe("readAliases", () => {
  it("asks the model only for names it has not read, and keeps the rest", async () => {
    const { model, prompts } = fakeModel({
      names: [{ name: "Joakim Berg", also: ["Jocke Berg", "joakim berg", ""] }],
    });

    const aliases = await readAliases(
      ["Joakim Berg", "Nils Landgren"],
      { "Nils Landgren": [], Gone: ["Borta"] },
      model,
    );

    expect(aliases).toEqual({
      "Joakim Berg": ["Jocke Berg"],
      "Nils Landgren": [],
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("Joakim Berg");
    expect(prompts[0]).not.toContain("Nils Landgren");
  });

  it("drops a spelling that is shorter than four letters or only a first name or surname of the follow", async () => {
    const { model } = fakeModel({
      names: [
        { name: "Joakim Berg", also: ["Berg", "Joakim", "JB", "Jocke Berg"] },
      ],
    });

    expect(await readAliases(["Joakim Berg"], {}, model)).toEqual({
      "Joakim Berg": ["Jocke Berg"],
    });
  });

  it("asks nothing without a model or new names, and leaves a name out when the model fails, to ask again next time", async () => {
    expect(await readAliases(["Joakim Berg"], {}, null)).toEqual({});
    const { model, prompts } = fakeModel(new Error("timeout"));
    expect(await readAliases(["Joakim Berg"], {}, model)).toEqual({});
    expect(
      await readAliases(["Nils Landgren"], { "Nils Landgren": [] }, model),
    ).toEqual({ "Nils Landgren": [] });
    expect(prompts).toHaveLength(1);
  });
});

describe("keptAliases", () => {
  it("keeps only the saved spellings the form still sends: a person can remove one, not add one", () => {
    const saved = { "Joakim Berg": ["Jocke Berg", "Joakim Berg Kent"] };
    expect(
      keptAliases(
        saved,
        JSON.stringify({ "Joakim Berg": ["Jocke Berg", "Ny"] }),
      ),
    ).toEqual({ "Joakim Berg": ["Jocke Berg"] });
    expect(keptAliases(saved, undefined)).toEqual(saved);
    expect(keptAliases(saved, "not json")).toEqual(saved);
  });
});
