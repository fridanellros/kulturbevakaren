import { render, screen } from "@testing-library/react";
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
});
