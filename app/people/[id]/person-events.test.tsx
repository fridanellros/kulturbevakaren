import { render, screen, within } from "@testing-library/react";
import type { EventCard, PersonEventsView } from "@/lib/people/person-events";
import { PersonEvents } from "./person-events";

const card = (overrides: Partial<EventCard>): EventCard => ({
  eventId: 1,
  title: "Nils Landgren Funk Unit",
  venueName: "Fasching",
  url: "https://example.com/landgren",
  ticketUrl: null,
  isNew: false,
  date: "2027-01-20",
  why: "Följer Nils Landgren",
  oneLiner: null,
  textBy: null,
  saved: false,
  until: null,
  ongoing: false,
  ...overrides,
});

const view: PersonEventsView = {
  person: { id: 7, name: "Liv" },
  search: {
    lookingFor: ["storband och jazz", "balett"],
    age: "",
    when: "helger",
    avoid: ["skräck"],
  },
  follows: [card({ saved: true })],
  elsewhere: [],
  interests: [
    card({
      eventId: 2,
      title: "Barnens balett",
      venueName: "Operan",
      url: "https://example.com/balett",
      date: "2027-02-06",
      why: "balett",
    }),
  ],
};

const noop = async () => {};

function show(props: Partial<Parameters<typeof PersonEvents>[0]> = {}) {
  return render(
    <PersonEvents
      view={view}
      tab="alla"
      toggleSaved={noop}
      markViewed={noop}
      {...props}
    />,
  );
}

describe("PersonEvents", () => {
  it("says when the types allow none of the interests", () => {
    show({
      view: {
        ...view,
        search: { lookingFor: [], age: "", when: "", avoid: [] },
      },
    });

    expect(
      screen.getByText(/Inga intressen för de valda typerna/),
    ).toHaveTextContent("Inga intressen för de valda typerna. Ändra");
  });

  it("says what the search is based on, with a way to change it", () => {
    show();
    const line = screen.getByText(/Letar efter/);

    expect(line).toHaveTextContent(
      "Letar efter: storband och jazz, balett · När: helger · Undviker: skräck",
    );
    expect(line).not.toHaveTextContent("Ålder");
    expect(within(line).getByRole("link", { name: "Ändra" })).toHaveAttribute(
      "href",
      "/people/7/settings",
    );
  });

  it("shows the person's events in two groups, with a way back", () => {
    show();

    expect(
      screen.getByRole("heading", { level: 1, name: "Evenemang för Liv" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tillbaka" })).toHaveAttribute(
      "href",
      "/",
    );
    const follows = screen.getByRole("region", { name: "Liv följer" });
    const interests = screen.getByRole("region", {
      name: "Passar Livs intressen",
    });
    expect(within(follows).getAllByRole("article")).toHaveLength(1);
    expect(within(interests).getByRole("article")).toHaveTextContent(
      "6febBarnens balettOperanbalett",
    );
  });

  it("shows the last day of a run, and Pågår for one that is already on", () => {
    render(
      <PersonEvents
        view={{
          ...view,
          follows: [],
          interests: [
            card({
              eventId: 2,
              title: "Omfamnad",
              date: "2027-02-01",
              until: "2027-03-14",
            }),
            card({
              eventId: 3,
              title: "BARN",
              date: "2027-01-05",
              until: "2027-05-30",
              ongoing: true,
            }),
          ],
        }}
        tab="alla"
        toggleSaved={async () => {}}
        markViewed={async () => {}}
      />,
    );

    const [coming, on] = screen.getAllByRole("article");
    expect(coming).toHaveTextContent(/^1feb/);
    expect(coming).toHaveTextContent("t.o.m. 14 mars");
    expect(on).toHaveTextContent(/^Pågår/);
    expect(on).toHaveTextContent("t.o.m. 30 maj");
  });

  it("gives the year of a last day in a later year", () => {
    render(
      <PersonEvents
        view={{
          ...view,
          follows: [],
          interests: [
            card({ date: "2027-01-05", until: "2028-01-07", ongoing: true }),
          ],
        }}
        tab="alla"
        toggleSaved={async () => {}}
        markViewed={async () => {}}
      />,
    );

    expect(screen.getByRole("article")).toHaveTextContent("t.o.m. 7 jan 2028");
  });

  it("shows follows from other places in a group of their own", () => {
    render(
      <PersonEvents
        view={{
          ...view,
          elsewhere: [
            card({
              eventId: 9,
              title: "Nick Cave",
              why: "Följer Nick Cave, i Malmö",
            }),
          ],
        }}
        tab="alla"
        toggleSaved={async () => {}}
        markViewed={async () => {}}
      />,
    );

    const group = screen.getByRole("region", {
      name: "Liv följer, på andra orter",
    });
    expect(
      within(group).getByText("Följer Nick Cave, i Malmö"),
    ).toBeInTheDocument();
  });

  it("has a link to the person's watch settings", () => {
    show();

    expect(
      screen.getByRole("link", { name: "Ändra bevakning för Liv" }),
    ).toHaveAttribute("href", "/people/7/settings");
  });

  it("links each event to the venue's own page, with a star", () => {
    show();

    expect(
      screen.getByRole("link", { name: "Nils Landgren Funk Unit" }),
    ).toHaveAttribute("href", "https://example.com/landgren");
    expect(
      screen.getByRole("button", {
        name: "Ta bort Nils Landgren Funk Unit från sparade",
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Spara Barnens balett" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("makes the whole card open the event's page, with the star and the ticket link on top", () => {
    show({
      view: {
        ...view,
        follows: [card({ ticketUrl: "https://www.ticketmaster.se/event/1" })],
      },
    });

    const link = screen.getByRole("link", { name: "Nils Landgren Funk Unit" });
    const article = link.closest("article");
    // One link to the page, stretched over the card by CSS (.card-link).
    expect(link).toHaveClass("card-link");
    expect(article).toHaveClass("event-card-linked");
    expect(
      within(article!)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual([
      "https://example.com/landgren",
      "https://www.ticketmaster.se/event/1",
    ]);
  });

  it("gives a ticket link beside the page link, when there is one", () => {
    show({
      view: {
        ...view,
        follows: [card({ ticketUrl: "https://www.ticketmaster.se/event/1" })],
      },
    });

    expect(
      screen.getByRole("link", {
        name: "Biljetter till Nils Landgren Funk Unit",
      }),
    ).toHaveAttribute("href", "https://www.ticketmaster.se/event/1");
    // Barnens balett has no ticket link.
    expect(screen.getAllByRole("link", { name: /^Biljetter/ })).toHaveLength(1);
  });

  it("shows each event's one-liner, crediting a licensed text it was adapted from", () => {
    show({
      view: {
        ...view,
        follows: [card({ oneLiner: "Funk med trombon." })],
        interests: [
          card({
            eventId: 2,
            title: "Barnens balett",
            oneLiner: "Dans för barn.",
            textBy: "Stockholm Business Region AB (Visit Stockholm)",
          }),
        ],
      },
    });

    const [follows, interests] = screen.getAllByRole("article");
    expect(within(follows!).getByText("Funk med trombon.")).toBeVisible();
    expect(within(follows!).queryByText(/CC BY/)).not.toBeInTheDocument();
    expect(within(interests!).getByText("Dans för barn.")).toBeVisible();
    expect(
      within(interests!).getByRole("link", { name: "CC BY 4.0" }),
    ).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
    expect(interests).toHaveTextContent(
      "Text: Stockholm Business Region AB (Visit Stockholm), CC BY 4.0, sammanfattad",
    );
  });

  it("shows only new events on the Nya tab, and marks them on Alla", () => {
    const withNew = {
      ...view,
      interests: [
        ...view.interests,
        card({ eventId: 3, title: "Ny jazz", isNew: true }),
      ],
    };
    show({ view: withNew, tab: "nya" });

    expect(screen.getByRole("link", { name: "Nya" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Ny jazz" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Nils Landgren Funk Unit" }),
    ).not.toBeInTheDocument();

    show({ view: withNew, tab: "alla" });
    const article = screen
      .getAllByRole("link", { name: "Ny jazz" })
      .at(-1)
      ?.closest("article");
    expect(article).toHaveTextContent("Ny");
  });

  it("says when nothing is new", () => {
    show({ tab: "nya" });

    expect(
      screen.getByText("Inget nytt sedan förra hämtningen du såg."),
    ).toBeInTheDocument();
  });

  it("shows only saved events on the Sparade tab", () => {
    show({ tab: "sparade" });

    expect(screen.getByRole("link", { name: "Sparade" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Alla" })).toHaveAttribute(
      "href",
      "/people/7",
    );
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(
      screen.queryByRole("region", { name: "Passar Livs intressen" }),
    ).not.toBeInTheDocument();
  });

  it("says what to do when nothing is saved or found yet", () => {
    const empty = { ...view, follows: [], interests: [] };
    const { unmount } = show({ view: empty, tab: "sparade" });
    expect(
      screen.getByText(
        "Inget sparat än. Tryck på stjärnan vid ett evenemang så hamnar det här.",
      ),
    ).toBeInTheDocument();
    unmount();

    show({ view: empty });
    expect(
      screen.getByText("Inga evenemang än. De dyker upp efter nästa hämtning."),
    ).toBeInTheDocument();
  });

  it("uses the right genitive for a name ending in s", () => {
    show({ view: { ...view, person: { id: 7, name: "Nils" } } });

    expect(
      screen.getByRole("region", { name: "Passar Nils intressen" }),
    ).toBeInTheDocument();
  });

  it("notes that the events have been viewed", () => {
    const markViewed = vi.fn(noop);
    show({ markViewed });

    expect(markViewed).toHaveBeenCalledWith(7);
  });
});
