import { render, screen, within } from "@testing-library/react";
import { Home } from "./home";

// useRouter needs a running Next app; the sign-out button only calls refresh().
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

// The page itself (app/page.tsx) is an async Server Component, which Vitest
// cannot render; it only reads the user and the last run and renders this
// view. The smoke test in CI fetches the real page from the built image.

const anna = { id: "u1", name: "Anna", email: "anna@example.com" };

describe("Home", () => {
  it("shows the app name as the main heading", () => {
    render(<Home user={null} signIn="on" lastRun={null} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Kulturbevakaren" }),
    ).toBeInTheDocument();
  });

  it("offers only sign-in to someone who is not signed in", () => {
    render(<Home user={null} signIn="on" lastRun={null} />);

    expect(
      screen.getByRole("button", { name: "Logga in med Google" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Hämta evenemang nu" }),
    ).not.toBeInTheDocument();
  });

  it("says why sign-in failed when Google sent the user back with an error", () => {
    render(
      <Home
        user={null}
        signIn="on"
        signInError="unable_to_create_user"
        lastRun={null}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Inloggningen gick inte. Kontot kanske inte finns med bland dem som får logga in.",
    );
  });

  it("says that sign-in is switched off instead of offering it", () => {
    render(<Home user={null} signIn="off" lastRun={null} />);

    expect(screen.getByText("Inloggningen är avstängd.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Logga in med Google" }),
    ).not.toBeInTheDocument();
  });

  it("shows who is signed in, a sign-out button and the fetch panel", () => {
    render(<Home user={anna} signIn="on" lastRun={null} />);

    expect(screen.getByText("Inloggad som Anna")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Logga ut" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Hämta evenemang nu" }),
    ).toBeInTheDocument();
  });

  it("shows a card per person, with what they follow or their gift date", () => {
    const person = {
      freeText: "",
      types: [],
      giftDate: null,
      newEvents: 0,
      isSelf: false,
    };
    render(
      <Home
        user={anna}
        signIn="on"
        lastRun={null}
        people={[
          {
            ...person,
            id: 1,
            name: "Jag",
            follows: ["Nils Landgren"],
            interests: ["barnteater", "balett"],
          },
          {
            ...person,
            id: 2,
            name: "Mormor",
            giftDate: "2027-03-14",
            follows: [],
            interests: ["opera"],
          },
        ]}
      />,
    );

    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("JagNils Landgren, barnteater, balett");
    expect(cards[1]).toHaveTextContent("MormorPresent till 14 mars");
    expect(
      screen.getByRole("heading", { level: 2, name: "Mormor" }),
    ).toBeInTheDocument();
  });

  it("marks the user's own card with Du", () => {
    const person = {
      freeText: "",
      types: [],
      giftDate: null,
      follows: [],
      interests: [],
      newEvents: 0,
    };
    render(
      <Home
        user={anna}
        signIn="on"
        lastRun={null}
        people={[
          { ...person, id: 1, name: "Anna", isSelf: true },
          { ...person, id: 2, name: "Mormor", isSelf: false },
        ]}
      />,
    );

    const [own, other] = screen.getAllByRole("article");
    expect(within(own!).getByText("Du")).toBeVisible();
    expect(within(other!).queryByText("Du")).not.toBeInTheDocument();
  });

  it("offers to add a person, and says so when there are none yet", () => {
    render(<Home user={anna} signIn="on" lastRun={null} people={[]} />);

    expect(
      screen.getByText("Lägg till den första personen du vill bevaka åt."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Lägg till person" }),
    ).toHaveAttribute("href", "/people/new");
  });

  it("has a link to each person's watch settings", () => {
    render(
      <Home
        user={anna}
        signIn="on"
        lastRun={null}
        people={[
          {
            id: 4,
            name: "Jag",
            freeText: "",
            types: [],
            giftDate: null,
            follows: [],
            interests: [],
            newEvents: 0,
            isSelf: false,
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Ändra bevakning för Jag" }),
    ).toHaveAttribute("href", "/people/4/settings");
  });

  it("links each card to the person's events and says how many are new", () => {
    const person = {
      freeText: "",
      types: [],
      giftDate: null,
      follows: [],
      interests: [],
      isSelf: false,
    };
    render(
      <Home
        user={anna}
        signIn="on"
        lastRun={null}
        people={[
          { ...person, id: 1, name: "Jag", newEvents: 3 },
          { ...person, id: 2, name: "Liv", newEvents: 1 },
          { ...person, id: 3, name: "Tilda", newEvents: 0 },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "Jag" })).toHaveAttribute(
      "href",
      "/people/1",
    );
    const cards = screen.getAllByRole("article");
    expect(cards[0]).toHaveTextContent("3 nya evenemang");
    expect(cards[1]).toHaveTextContent("1 nytt evenemang");
    expect(cards[2]).toHaveTextContent("Inget nytt");
    expect(
      screen.getByRole("link", { name: "3 nya evenemang" }),
    ).toHaveAttribute("href", "/people/1?visa=nya");
    expect(screen.queryByRole("link", { name: "Inget nytt" })).toBeNull();
  });
});
