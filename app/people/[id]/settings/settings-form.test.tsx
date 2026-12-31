import { act, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_INTERESTS } from "@/lib/events/default-profile";
import type { SettingsState } from "./actions";
import { SettingsForm } from "./settings-form";

const never = () => new Promise<SettingsState>(() => {});

const person = {
  id: 7,
  name: "Liv",
  giftDate: null,
  freeText: "",
  follows: ["Nils Landgren"],
  types: ["theatre" as const, "dance" as const],
  interests: DEFAULT_INTERESTS,
  reading: { by: "default" as const, avoid: [], age: "", when: "" },
  isSelf: false,
  followAliases: {} as Record<string, string[]>,
  birthYear: null,
  followsElsewhere: false,
  region: "stockholm",
};

function show(save = never, remove = async () => {}) {
  return render(<SettingsForm person={person} save={save} remove={remove} />);
}

/** Liv as the language model read "Storband och jazz, gärna helger. Inget läskigt." */
const readByModel = {
  ...person,
  freeText: "Storband och jazz, gärna helger. Inget läskigt.",
  types: ["concert" as const],
  interests: [
    {
      label: "storband och jazz",
      types: ["concert" as const],
      words: ["storband", "jazz"],
    },
    { label: "teater", types: ["theatre" as const], words: [] },
  ],
  reading: {
    by: "model" as const,
    avoid: ["skräck", "spöken"],
    age: "",
    when: "helger",
  },
};

/** What the form would send, as the browser builds it. */
function sent(): FormData {
  const form = screen.getByRole("button", { name: "Spara" }).closest("form");
  if (!form) throw new Error("no form");
  return new FormData(form);
}

describe("SettingsForm", () => {
  it("is the person's watch settings, with a way back to their events", () => {
    show();

    expect(
      screen.getByRole("heading", { level: 1, name: "Livs bevakning" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tillbaka" })).toHaveAttribute(
      "href",
      "/people/7",
    );
    expect(sent().get("personId")).toBe("7");
  });

  it("shows the saved birth year", () => {
    render(
      <SettingsForm
        person={{ ...person, birthYear: 2016 }}
        save={never}
        remove={async () => {}}
      />,
    );

    expect(screen.getByLabelText("Födelseår (frivilligt)")).toHaveValue("2016");
    expect(sent().get("birthYear")).toBe("2016");
  });

  it("asks whether to show follows from outside the region too, and keeps the answer", () => {
    render(
      <SettingsForm
        person={{ ...person, followsElsewhere: true }}
        save={never}
        remove={async () => {}}
      />,
    );

    const box = screen.getByRole("checkbox", {
      name: /Visa även utanför Stor-Stockholm/,
    });
    expect(box).toBeChecked();
    expect(sent().get("followsElsewhere")).toBe("on");
    fireEvent.click(box);
    expect(sent().get("followsElsewhere")).toBeNull();
  });

  it("asks for the home region, and names it in the switch", () => {
    render(
      <SettingsForm
        person={{ ...person, region: "goteborg" }}
        save={never}
        remove={async () => {}}
      />,
    );

    expect(screen.getByLabelText("Område")).toHaveValue("goteborg");
    expect(
      screen.getByRole("option", { name: "Stor-Stockholm" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: /Visa även utanför Göteborgsregionen/,
      }),
    ).toBeInTheDocument();
    expect(sent().get("region")).toBe("goteborg");
    fireEvent.change(screen.getByLabelText("Område"), {
      target: { value: "stockholm" },
    });
    expect(
      screen.getByRole("checkbox", {
        name: /Visa även utanför Stor-Stockholm/,
      }),
    ).toBeInTheDocument();
  });

  it("has the save button at the top, saying when there are changes to save", () => {
    show();

    const button = screen.getByRole("button", { name: "Spara" });
    expect(
      button.compareDocumentPosition(screen.getByLabelText("Namn")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("Allt är sparat");

    fireEvent.change(screen.getByLabelText("Namn"), {
      target: { value: "Livia" },
    });
    expect(screen.getByRole("status")).toHaveTextContent("Osparade ändringar");
  });

  it("marks a name as not saved until the settings are saved", () => {
    show();

    fireEvent.change(screen.getByLabelText("Artist, grupp eller person"), {
      target: { value: "Cirkus Cirkör" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Följ" }));

    const added = screen
      .getByRole("button", { name: "Sluta följa Cirkus Cirkör" })
      .closest("li");
    expect(added).toHaveTextContent("inte sparad");
    expect(
      screen
        .getByRole("button", { name: "Sluta följa Nils Landgren" })
        .closest("li"),
    ).not.toHaveTextContent("inte sparad");
    expect(screen.getByRole("status")).toHaveTextContent("Osparade ändringar");
  });

  it("counts a removed name as a change to save", () => {
    show();

    fireEvent.click(
      screen.getByRole("button", { name: "Sluta följa Nils Landgren" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Osparade ändringar");
  });

  it("shows the other spellings a follow matches, and removes one", () => {
    render(
      <SettingsForm
        person={{
          ...person,
          followAliases: { "Nils Landgren": ["Nisse Landgren", "N. Landgren"] },
        }}
        save={never}
        remove={async () => {}}
      />,
    );

    expect(screen.getByText(/matchar också/)).toHaveTextContent(
      "matchar också: Nisse Landgren, N. Landgren",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Matcha inte N. Landgren" }),
    );

    expect(screen.getByText(/matchar också/)).not.toHaveTextContent(
      "N. Landgren",
    );
    expect(JSON.parse(String(sent().get("aliases")))).toEqual({
      "Nils Landgren": ["Nisse Landgren"],
    });
    expect(screen.getByRole("status")).toHaveTextContent("Osparade ändringar");
  });

  it("asks before going back with unsaved changes", () => {
    show();
    const back = screen.getByRole("link", { name: "Tillbaka" });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);

    // Nothing changed: no question.
    expect(fireEvent.click(back)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Namn"), {
      target: { value: "Livia" },
    });
    expect(fireEvent.click(back)).toBe(false);
    expect(confirm).toHaveBeenCalledWith("Lämna utan att spara ändringarna?");
    confirm.mockRestore();
  });

  it("adds and removes followed names", () => {
    show();
    const input = screen.getByLabelText("Artist, grupp eller person");

    fireEvent.change(input, { target: { value: "Cirkus Cirkör" } });
    fireEvent.click(screen.getByRole("button", { name: "Följ" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Sluta följa Nils Landgren" }),
    );

    expect(input).toHaveValue("");
    expect(sent().getAll("follows").filter(Boolean)).toEqual(["Cirkus Cirkör"]);
  });

  it("also follows a name that was typed but not added", () => {
    show();
    fireEvent.change(screen.getByLabelText("Artist, grupp eller person"), {
      target: { value: "Tamikrest" },
    });

    expect(sent().getAll("follows")).toContain("Tamikrest");
  });

  it("has no type switches: the free text says what the person wants", () => {
    show();

    expect(screen.queryByRole("group", { name: "Typer" })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Teater" })).toBeNull();
    expect(sent().getAll("types")).toEqual([]);
  });

  it("shows how the free text is read", () => {
    show();
    const reading = screen.getByRole("region", {
      name: "Så här tolkar appen det",
    });
    expect(reading).toHaveTextContent("Inga intressen ännu.");

    fireEvent.change(screen.getByLabelText("Vad tycker personen om?"), {
      target: { value: "jazz, stora band" },
    });
    expect(reading).toHaveTextContent("jazz");
    expect(reading).toHaveTextContent("stora band");
  });

  it("shows the language model's saved reading: what the person looks for, of which types, when, and what they avoid", () => {
    render(
      <SettingsForm
        person={{
          ...readByModel,
          reading: { ...readByModel.reading, skipTypes: ["opera"] },
        }}
        save={never}
        remove={async () => {}}
        languageModel
      />,
    );
    const reading = screen.getByRole("region", {
      name: "Så här tolkar appen det",
    });

    expect(reading).toHaveTextContent("Letar efter");
    expect(reading).toHaveTextContent("storband och jazz (konsert)");
    expect(reading).toHaveTextContent("teater (teater)");
    expect(reading).toHaveTextContent("Inte opera");
    expect(reading).toHaveTextContent("När helger");
    expect(reading).toHaveTextContent("Undviker skräck, spöken");
    expect(reading).not.toHaveTextContent("Ålder");
    expect(reading).not.toHaveTextContent("Tolkas på nytt");

    fireEvent.change(screen.getByLabelText("Vad tycker personen om?"), {
      target: { value: "Opera" },
    });
    expect(reading).toHaveTextContent("Tolkas på nytt när du sparar.");
    expect(reading).toHaveTextContent("storband och jazz");
  });

  it("says when the saved text was read without the language model", () => {
    render(
      <SettingsForm
        person={{
          ...person,
          freeText: "jazz",
          reading: { ...person.reading, by: "rules" },
        }}
        save={never}
        remove={async () => {}}
        languageModel
      />,
    );

    expect(
      screen.getByRole("region", { name: "Så här tolkar appen det" }),
    ).toHaveTextContent("Tolkat utan språkmodell");
  });

  it("shows the errors and keeps what was sent", async () => {
    const save = vi.fn(async (): Promise<SettingsState> => ({
      errors: { follows: "Högst 100 tecken per namn." },
      values: {
        name: "Liv",
        freeText: "jazz",
        follows: ["Cirkus Cirkör"],
      },
    }));
    show(save);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Spara" }));
    });

    expect(save).toHaveBeenCalled();
    expect(screen.getByText("Högst 100 tecken per namn.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sluta följa Cirkus Cirkör" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Vad tycker personen om?")).toHaveValue(
      "jazz",
    );
  });

  it("says when the session has ended or the person is gone", async () => {
    show(async () => ({ status: "notFound" }));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Spara" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Personen finns inte längre.",
    );
  });

  it("offers no delete for the user's own person", () => {
    render(
      <SettingsForm
        person={{ ...person, isSelf: true }}
        save={never}
        remove={async () => {}}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Ta bort Liv" }),
    ).not.toBeInTheDocument();
  });

  it("asks before deleting the person", () => {
    const remove = vi.fn(async () => {});
    show(never, remove);

    fireEvent.click(screen.getByRole("button", { name: "Ta bort Liv" }));
    expect(remove).not.toHaveBeenCalled();
    expect(
      screen.getByText("Liv och alla sparade evenemang försvinner."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Avbryt" }));
    expect(
      screen.queryByRole("button", { name: "Ja, ta bort" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ta bort Liv" }));
    fireEvent.click(screen.getByRole("button", { name: "Ja, ta bort" }));
    expect(remove).toHaveBeenCalledWith(7);
  });
});

describe("SettingsForm: suggestions", () => {
  const suggestions = [
    {
      kind: "interest" as const,
      text: "storband",
      why: "Du har stjärnmärkt två storbandskonserter.",
      direction: "more" as const,
    },
    {
      kind: "follow" as const,
      text: "Exempelkvartetten",
      why: "De spelar på tre av dina stjärnmärkta.",
      direction: "more" as const,
    },
    {
      kind: "interest" as const,
      text: "nycirkus",
      why: "Något annat i närheten.",
      direction: "new" as const,
    },
  ];

  function showWith(dismiss = async () => {}) {
    const suggest = vi.fn(async () => suggestions);
    render(
      <SettingsForm
        person={person}
        save={never}
        remove={async () => {}}
        languageModel
        suggest={suggest}
        dismiss={dismiss}
      />,
    );
    return suggest;
  }

  it("asks for suggestions only when asked, and says what each is built on", async () => {
    const suggest = showWith();
    expect(suggest).not.toHaveBeenCalled();

    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Ge förslag" })),
    );

    expect(suggest).toHaveBeenCalledWith(person.id);
    expect(screen.getByText("Mer av det du gillar")).toBeInTheDocument();
    expect(screen.getByText("Något nytt")).toBeInTheDocument();
    expect(
      screen.getByText("Du har stjärnmärkt två storbandskonserter."),
    ).toBeInTheDocument();
  });

  it("adds an accepted suggestion to the free text or the follows, as a change to save", async () => {
    showWith();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Ge förslag" })),
    );

    fireEvent.click(screen.getByRole("button", { name: "Lägg till storband" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Lägg till Exempelkvartetten" }),
    );

    expect(screen.getByLabelText("Vad tycker personen om?")).toHaveValue(
      "storband",
    );
    expect(sent().getAll("follows")).toContain("Exempelkvartetten");
    expect(screen.getByRole("status")).toHaveTextContent("Osparade ändringar");
    expect(
      screen.queryByRole("button", { name: "Lägg till storband" }),
    ).toBeNull();
  });

  it("remembers a suggestion turned down", async () => {
    const dismiss = vi.fn(async () => {});
    showWith(dismiss);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Ge förslag" })),
    );

    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: "Nej tack till nycirkus" }),
      ),
    );

    expect(dismiss).toHaveBeenCalledWith(person.id, "nycirkus");
    expect(screen.queryByText("nycirkus")).toBeNull();
  });

  it("offers no suggestions without the language model", () => {
    show();
    expect(screen.queryByRole("button", { name: "Ge förslag" })).toBeNull();
  });
});
