import { act, fireEvent, render, screen } from "@testing-library/react";
import type { FetchRunView } from "@/lib/jobs/fetch-runs";
import { FetchPanel, type FetchOutcome } from "./fetch-panel";

// useRouter needs a running Next app; the panel only calls refresh().
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const partialRun: FetchRunView = {
  startedAtText: "29 dec. 2026 04:00",
  status: "partial",
  inserted: 2,
  updated: 277,
  deleted: 3,
  error: "Tickster: HTTP 503",
  sources: [
    {
      id: "visit-stockholm",
      name: "Visit Stockholm",
      status: "succeeded",
      inserted: 2,
      updated: 277,
    },
    {
      id: "tickster",
      name: "Tickster",
      status: "failed",
      error: "Tickster: HTTP 503",
    },
    {
      id: "ticketmaster",
      name: "Ticketmaster",
      status: "disabled",
      reason: "TICKETMASTER_API_KEY missing",
    },
  ],
};

const never = () => new Promise<FetchOutcome>(() => {});

describe("FetchPanel", () => {
  afterEach(() => vi.useRealTimers());

  it("says when nothing has been fetched yet", () => {
    render(<FetchPanel lastRun={null} fetchNow={never} />);

    expect(
      screen.getByText("Inga evenemang har hämtats än."),
    ).toBeInTheDocument();
  });

  it("shows the last run: when, how it went, the counts, what failed, and each source on request", () => {
    render(<FetchPanel lastRun={partialRun} fetchNow={never} />);

    expect(
      screen.getByText("Misslyckades: Tickster (Tickster: HTTP 503)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Alla källor (3)").closest("details"),
    ).not.toHaveAttribute("open");

    expect(
      screen.getByText("Senast: 29 dec. 2026 04:00, delvis klar"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("2 nya, 277 uppdaterade, 3 borttagna"),
    ).toBeInTheDocument();
    const sources = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(sources).toEqual([
      "Visit Stockholm: 2 nya, 277 uppdaterade",
      "Tickster: misslyckades (Tickster: HTTP 503)",
      "Ticketmaster: avstängd (TICKETMASTER_API_KEY missing)",
    ]);
  });

  it("shows a run that was cut off as interrupted", () => {
    render(
      <FetchPanel
        lastRun={{
          ...partialRun,
          status: "interrupted",
          inserted: null,
          updated: null,
          deleted: null,
          sources: [],
        }}
        fetchNow={never}
      />,
    );

    expect(
      screen.getByText("Senast: 29 dec. 2026 04:00, avbruten"),
    ).toBeInTheDocument();
  });

  it("has a gear to the sources", () => {
    render(<FetchPanel lastRun={null} fetchNow={never} />);

    expect(screen.getByRole("link", { name: "Välj källor" })).toHaveAttribute(
      "href",
      "/sources",
    );
  });

  it("says so when the last run cannot be read", () => {
    render(<FetchPanel lastRun="unavailable" fetchNow={never} />);

    expect(
      screen.getByText("Kunde inte läsa den senaste hämtningen."),
    ).toBeInTheDocument();
  });

  it("disables the button while a run is already going", () => {
    render(
      <FetchPanel
        lastRun={{ ...partialRun, status: "running" }}
        fetchNow={never}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Hämta evenemang nu" }),
    ).toBeDisabled();
  });

  it("disables the button while it starts the run, then says it has started", async () => {
    let finish: (outcome: FetchOutcome) => void = () => {};
    const fetchNow = () =>
      new Promise<FetchOutcome>((resolve) => {
        finish = resolve;
      });
    render(<FetchPanel lastRun={partialRun} fetchNow={fetchNow} />);

    fireEvent.click(screen.getByRole("button", { name: "Hämta evenemang nu" }));

    expect(
      await screen.findByRole("button", { name: "Hämtar…" }),
    ).toBeDisabled();
    await act(async () => finish({ status: "started" }));
    expect(
      screen.getByRole("button", { name: "Hämta evenemang nu" }),
    ).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Hämtningen har startat.",
    );
  });

  it("shows a run that is going as progress, and reads it again every few seconds", () => {
    vi.useFakeTimers();
    refresh.mockClear();
    const waiting = (id: string) => ({
      id,
      name: id,
      status: "waiting" as const,
    });
    const { rerender } = render(
      <FetchPanel
        lastRun={{
          ...partialRun,
          status: "running",
          inserted: null,
          updated: null,
          deleted: null,
          sources: [
            partialRun.sources[0]!,
            partialRun.sources[1]!,
            waiting("c"),
            waiting("d"),
          ],
        }}
        fetchNow={never}
      />,
    );

    const bar = screen.getByRole("progressbar", { name: "Hämtning" });
    expect(bar).toHaveAttribute("value", "2");
    expect(bar).toHaveAttribute("max", "4");
    expect(screen.getByText("Hämtar … 2 av 4 källor")).toBeInTheDocument();
    expect(screen.queryByText(/Alla källor/)).toBeNull();
    act(() => vi.advanceTimersByTime(3000));
    expect(refresh).toHaveBeenCalledTimes(1);

    rerender(
      <FetchPanel
        lastRun={{
          ...partialRun,
          status: "running",
          inserted: null,
          updated: null,
          deleted: null,
        }}
        fetchNow={never}
      />,
    );
    expect(
      screen.getByText("Alla källor lästa, skriver sammanfattningar …"),
    ).toBeInTheDocument();

    rerender(<FetchPanel lastRun={partialRun} fetchNow={never} />);
    act(() => vi.advanceTimersByTime(9000));
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it.each<[FetchOutcome, string]>([
    [
      { status: "skipped" },
      "En hämtning pågår redan. Försök igen om en stund.",
    ],
    [{ status: "error" }, "Något gick fel. Försök igen senare."],
  ])("tells the result %j", async (outcome, message) => {
    render(<FetchPanel lastRun={partialRun} fetchNow={async () => outcome} />);

    fireEvent.click(screen.getByRole("button", { name: "Hämta evenemang nu" }));

    expect(await screen.findByRole("status")).toHaveTextContent(message);
  });
});
