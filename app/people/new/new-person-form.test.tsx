import { act, fireEvent, render, screen } from "@testing-library/react";
import type { NewPersonState } from "./actions";
import { NewPersonForm } from "./new-person-form";

const never = () => new Promise<NewPersonState>(() => {});

describe("NewPersonForm", () => {
  it("asks for a name and what the person likes, with a way back", () => {
    render(<NewPersonForm createPerson={never} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Vem vill du bevaka åt?" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Namn")).toBeRequired();
    expect(
      screen.getByLabelText("Vad tycker personen om?"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tillbaka" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(
      screen.getByText("Bara du ser den här personen och dess evenemang."),
    ).toBeInTheDocument();
  });

  it("asks for the home region, Stor-Stockholm to start with", () => {
    render(<NewPersonForm createPerson={never} />);

    expect(screen.getByLabelText("Område")).toHaveValue("stockholm");
    expect(
      screen.getByRole("option", { name: "Göteborgsregionen" }),
    ).toBeInTheDocument();
  });

  it("asks for an optional birth year, for age limits", () => {
    render(<NewPersonForm createPerson={never} />);

    const year = screen.getByLabelText("Födelseår (frivilligt)");
    expect(year).not.toBeRequired();
    expect(year).toHaveAttribute("name", "birthYear");
    expect(
      screen.getByText(
        "Evenemang med högre åldersgräns visas bara om personen följer artisten, och då med åldersgränsen utskriven.",
      ),
    ).toBeInTheDocument();
  });

  it("explains how the free text is read, and what empty text gives", () => {
    render(<NewPersonForm createPerson={never} />);

    expect(
      screen.getByLabelText("Vad tycker personen om?"),
    ).toHaveAccessibleDescription(
      "Skriv ord eller fraser med kommatecken emellan, t.ex. jazz, barnteater. Tomt ger inga intressen, bara de du följer.",
    );
  });

  it("suggests writing freely when the language model reads the text", () => {
    render(<NewPersonForm createPerson={never} languageModel />);

    expect(
      screen.getByLabelText("Vad tycker personen om?"),
    ).toHaveAccessibleDescription(
      "Skriv fritt, t.ex. Storband och jazz, gärna helger. Inget läskigt. Tomt ger inga intressen, bara de du följer.",
    );
  });

  it("starts from the template in plain sight: its follows and its interests as text", () => {
    render(<NewPersonForm createPerson={never} />);

    expect(
      screen.getByRole("button", { name: "Sluta följa Nils Landgren" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Vad tycker personen om?")).toHaveValue(
      "barnteater, balett",
    );
  });

  it("sends the follows that are left after removing and adding", async () => {
    const createPerson = vi.fn<
      (previous: NewPersonState, data: FormData) => Promise<NewPersonState>
    >(async () => ({}));
    render(<NewPersonForm createPerson={createPerson} />);

    fireEvent.change(screen.getByLabelText("Namn"), {
      target: { value: "Mormor" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Sluta följa Nils Landgren" }),
    );
    fireEvent.change(screen.getByLabelText("Artist, grupp eller person"), {
      target: { value: "Cirkus Cirkör" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Följ" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Skapa bevakning" }));
    });

    const sent = createPerson.mock.calls[0]?.[1];
    expect(sent?.getAll("follows").filter(Boolean)).toEqual(["Cirkus Cirkör"]);
  });

  it("asks for the gift date only in gift mode", () => {
    render(<NewPersonForm createPerson={never} />);
    expect(screen.queryByLabelText("Ges bort den")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Jag letar efter en present"));

    expect(screen.getByLabelText("Ges bort den")).toBeRequired();
    expect(
      screen.getByText("Vi visar bara evenemang efter det datumet."),
    ).toBeInTheDocument();
  });

  it("shows the errors next to their fields and keeps what was typed", async () => {
    const createPerson = vi.fn(async (): Promise<NewPersonState> => ({
      errors: { giftDate: "Datumet har redan varit." },
      values: {
        name: "Mormor",
        gift: "on",
        giftDate: "2026-01-01",
        freeText: "Opera",
        follows: ["Cirkus Cirkör"],
      },
    }));
    render(<NewPersonForm createPerson={createPerson} />);

    // The browser sends nothing until the required name is filled in.
    fireEvent.change(screen.getByLabelText("Namn"), {
      target: { value: "Mormor" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Skapa bevakning" }));
    });

    expect(createPerson).toHaveBeenCalled();
    const date = screen.getByLabelText("Ges bort den");
    expect(date).toHaveValue("2026-01-01");
    expect(date).toHaveAttribute("aria-invalid", "true");
    expect(date).toHaveAccessibleDescription("Datumet har redan varit.");
    expect(screen.getByLabelText("Namn")).toHaveValue("Mormor");
    expect(screen.getByLabelText("Vad tycker personen om?")).toHaveValue(
      "Opera",
    );
    expect(
      screen.getByRole("button", { name: "Sluta följa Cirkus Cirkör" }),
    ).toBeInTheDocument();
  });

  it("asks to sign in again when the session has ended", async () => {
    render(
      <NewPersonForm createPerson={async () => ({ status: "unauthorized" })} />,
    );

    // The browser sends nothing until the required name is filled in.
    fireEvent.change(screen.getByLabelText("Namn"), {
      target: { value: "Mormor" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Skapa bevakning" }));
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Du behöver logga in igen.",
    );
  });
});
