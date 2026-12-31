import { fireEvent, render, screen, within } from "@testing-library/react";
import { SourcesForm } from "./sources-form";

const sources = [
  { id: "visit-stockholm", name: "Visit Stockholm", region: "stockholm" },
  { id: "fasching", name: "Fasching", region: "stockholm" },
  { id: "pustervik", name: "Pustervik", region: "goteborg" },
];

const never = () => new Promise<void>(() => {});

function sent(): FormData {
  const form = screen.getByRole("button", { name: "Spara" }).closest("form");
  if (!form) throw new Error("no form");
  return new FormData(form);
}

describe("SourcesForm", () => {
  it("lists the sources by region, each with a switch, on unless switched off", () => {
    render(
      <SourcesForm sources={sources} switchedOff={["fasching"]} save={never} />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Källor" }),
    ).toBeInTheDocument();
    const stockholm = screen.getByRole("group", { name: "Stor-Stockholm" });
    expect(
      within(stockholm).getByRole("checkbox", { name: "Visit Stockholm" }),
    ).toBeChecked();
    expect(
      within(stockholm).getByRole("checkbox", { name: "Fasching" }),
    ).not.toBeChecked();
    expect(
      within(
        screen.getByRole("group", { name: "Göteborgsregionen" }),
      ).getByRole("checkbox", { name: "Pustervik" }),
    ).toBeChecked();
    expect(screen.getByRole("link", { name: "Tillbaka" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("sends the sources that are on", () => {
    render(<SourcesForm sources={sources} switchedOff={[]} save={never} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Pustervik" }));

    expect(sent().getAll("on")).toEqual(["visit-stockholm", "fasching"]);
  });
});
