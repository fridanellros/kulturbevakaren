import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
};

function show(save = never, remove = async () => {}) {
  return render(<SettingsForm person={person} save={save} remove={remove} />);
}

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

  it("has a switch per type, on for the person's types", () => {
    show();
    const types = screen.getByRole("group", { name: "Typer" });

    expect(within(types).getAllByRole("checkbox")).toHaveLength(9);
    expect(within(types).getByLabelText("Teater")).toBeChecked();
    expect(within(types).getByLabelText("Konsert")).not.toBeChecked();
    fireEvent.click(within(types).getByLabelText("Konsert"));
    expect(sent().getAll("types")).toEqual(["theatre", "dance", "concert"]);
  });

  it("shows how the free text is read, and which interests the types turn off", () => {
    show();
    const reading = screen.getByRole("region", {
      name: "Så här tolkar appen det",
    });
    expect(reading).toHaveTextContent("barnteater");
    expect(reading).toHaveTextContent("balett");

    fireEvent.click(screen.getByLabelText("Dans"));
    expect(reading).toHaveTextContent("balett (ingen av dess typer är vald)");

    fireEvent.change(screen.getByLabelText("Vad tycker personen om?"), {
      target: { value: "jazz, stora band" },
    });
    expect(reading).toHaveTextContent("jazz");
    expect(reading).toHaveTextContent("stora band");
    expect(reading).not.toHaveTextContent("barnteater");
  });

  it("shows the errors and keeps what was sent", async () => {
    const save = vi.fn(async (): Promise<SettingsState> => ({
      errors: { follows: "Högst 100 tecken per namn." },
      values: {
        name: "Liv",
        freeText: "jazz",
        follows: ["Cirkus Cirkör"],
        types: ["concert"],
      },
    }));
    show(save);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Spara" }));
    });

    expect(save).toHaveBeenCalled();
    expect(screen.getByText("Högst 100 tecken per namn.")).toBeInTheDocument();
    expect(screen.getByLabelText("Konsert")).toBeChecked();
    expect(screen.getByLabelText("Teater")).not.toBeChecked();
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
