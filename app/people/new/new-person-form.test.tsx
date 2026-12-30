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

  it("explains how the free text is read, and what empty text gives", () => {
    render(<NewPersonForm createPerson={never} />);

    expect(
      screen.getByLabelText("Vad tycker personen om?"),
    ).toHaveAccessibleDescription(
      "Skriv ord eller fraser med kommatecken emellan, t.ex. jazz, barnteater. Tomt ger standardprofilen: barnteater, balett.",
    );
  });

  it("suggests writing freely when the language model reads the text", () => {
    render(<NewPersonForm createPerson={never} languageModel />);

    expect(
      screen.getByLabelText("Vad tycker personen om?"),
    ).toHaveAccessibleDescription(
      "Skriv fritt, t.ex. Storband och jazz, gärna helger. Inget läskigt. Tomt ger standardprofilen: barnteater, balett.",
    );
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
