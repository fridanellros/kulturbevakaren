import { render, screen } from "@testing-library/react";
import { Home } from "./home";

// The page itself (app/page.tsx) is an async Server Component, which Vitest
// cannot render; it only reads the last run and renders this view. The smoke
// test in CI fetches the real page from the built image.
describe("Home", () => {
  it("shows the app name as the main heading", () => {
    render(<Home lastRun={null} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Kulturbevakaren" }),
    ).toBeInTheDocument();
  });

  it("has the fetch panel with its button", () => {
    render(<Home lastRun={null} />);

    expect(
      screen.getByRole("button", { name: "Hämta evenemang nu" }),
    ).toBeInTheDocument();
  });
});
