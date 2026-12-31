import Link from "next/link";
import { genitive } from "@/lib/people/names";
import type { EventCard, PersonEventsView } from "@/lib/people/person-events";
import { personTone } from "@/lib/people/colors";
import { BackIcon, GearIcon, StarIcon } from "../../icons";
import { MarkViewed } from "./mark-viewed";

interface Props {
  view: PersonEventsView;
  tab: "alla" | "nya" | "sparade";
  toggleSaved: (formData: FormData) => Promise<void>;
  markViewed: (personId: number) => Promise<void>;
}

/** "Evenemang för …": the person's events, by why they match, with a star each. */
export function PersonEvents({ view, tab, toggleSaved, markViewed }: Props) {
  const { person } = view;
  const shown = (cards: EventCard[]) =>
    tab === "sparade"
      ? cards.filter((card) => card.saved)
      : tab === "nya"
        ? cards.filter((card) => card.isNew)
        : cards;
  const groups = [
    {
      id: "follows",
      title: `${person.name} följer`,
      cards: shown(view.follows),
    },
    {
      id: "interests",
      title: `Passar ${genitive(person.name)} intressen`,
      cards: shown(view.interests),
    },
    {
      id: "elsewhere",
      title: `${person.name} följer, på andra orter`,
      cards: shown(view.elsewhere),
    },
  ].filter((group) => group.cards.length > 0);
  const base = `/people/${person.id}`;

  return (
    <main>
      <MarkViewed personId={person.id} markViewed={markViewed} />
      <header className={`page-header ${personTone(person.id)}`}>
        <div className="page-header-bar">
          <Link className="icon-button" href="/" aria-label="Tillbaka">
            <BackIcon />
          </Link>
          <Link
            className="icon-button"
            href={`${base}/settings`}
            aria-label={`Ändra bevakning för ${person.name}`}
          >
            <GearIcon />
          </Link>
        </div>
        <h1>Evenemang för {person.name}</h1>
        <SearchSummary search={view.search} settings={`${base}/settings`} />
        <nav aria-label="Visa" className="chips">
          <Link
            className="chip"
            href={base}
            aria-current={tab === "alla" ? "page" : undefined}
          >
            Alla
          </Link>
          <Link
            className="chip"
            href={`${base}?visa=nya`}
            aria-current={tab === "nya" ? "page" : undefined}
          >
            Nya
          </Link>
          <Link
            className="chip"
            href={`${base}?visa=sparade`}
            aria-current={tab === "sparade" ? "page" : undefined}
          >
            Sparade
          </Link>
        </nav>
      </header>
      {groups.length === 0 && (
        <p>
          {tab === "sparade"
            ? "Inget sparat än. Tryck på stjärnan vid ett evenemang så hamnar det här."
            : tab === "nya"
              ? "Inget nytt sedan förra hämtningen du såg."
              : "Inga evenemang än. De dyker upp efter nästa hämtning."}
        </p>
      )}
      {groups.map((group) => (
        <section
          key={group.id}
          aria-labelledby={`${group.id}-heading`}
          className="event-group"
        >
          <h2 id={`${group.id}-heading`}>{group.title}</h2>
          {group.cards.map((card) => (
            <article
              key={card.eventId}
              className={
                card.url ? "event-card event-card-linked" : "event-card"
              }
            >
              <p className="event-date">
                {card.ongoing ? (
                  <span className="ongoing">Pågår</span>
                ) : (
                  <>
                    <span className="day">
                      {Number(card.date.slice(8, 10))}
                    </span>
                    <span>{MONTHS[Number(card.date.slice(5, 7)) - 1]}</span>
                  </>
                )}
              </p>
              <div className="event-body">
                <h3>
                  {card.url ? (
                    <a className="card-link" href={card.url}>
                      {card.title}
                    </a>
                  ) : (
                    card.title
                  )}
                  {tab !== "nya" && card.isNew && (
                    <span className="new-badge">Ny</span>
                  )}
                </h3>
                {card.venueName && <p className="muted">{card.venueName}</p>}
                {card.ticketUrl && (
                  <p className="event-tickets">
                    <a
                      href={card.ticketUrl}
                      aria-label={`Biljetter till ${card.title}`}
                    >
                      Biljetter
                    </a>
                  </p>
                )}
                {card.until && (
                  <p className="muted">
                    t.o.m. {Number(card.until.slice(8, 10))}{" "}
                    {MONTHS[Number(card.until.slice(5, 7)) - 1]}
                    {card.until.slice(0, 4) !== card.date.slice(0, 4) &&
                      ` ${card.until.slice(0, 4)}`}
                  </p>
                )}
                {card.oneLiner && (
                  <p className="event-one-liner">{card.oneLiner}</p>
                )}
                <p className="event-why">{card.why}</p>
                {card.oneLiner && card.textBy && (
                  <p className="event-credit">
                    Text: {card.textBy},{" "}
                    <a href="https://creativecommons.org/licenses/by/4.0/">
                      CC BY 4.0
                    </a>
                    , sammanfattad
                  </p>
                )}
              </div>
              <form action={toggleSaved}>
                <input type="hidden" name="personId" value={person.id} />
                <input type="hidden" name="eventId" value={card.eventId} />
                {card.alsoEventIds?.map((id) => (
                  <input key={id} type="hidden" name="eventId" value={id} />
                ))}
                <input type="hidden" name="saved" value={String(!card.saved)} />
                <button
                  type="submit"
                  className="icon-button"
                  aria-pressed={card.saved}
                  aria-label={
                    card.saved
                      ? `Ta bort ${card.title} från sparade`
                      : `Spara ${card.title}`
                  }
                >
                  <StarIcon filled={card.saved} />
                </button>
              </form>
            </article>
          ))}
        </section>
      ))}
    </main>
  );
}

const MONTHS = [
  "jan",
  "feb",
  "mars",
  "apr",
  "maj",
  "juni",
  "juli",
  "aug",
  "sep",
  "okt",
  "nov",
  "dec",
];

/**
 * What the search is based on, in one line: the interests, and the reading's
 * age, when and avoids where it says any.
 */
function SearchSummary({
  search,
  settings,
}: {
  search: PersonEventsView["search"];
  settings: string;
}) {
  const parts = [
    ["Letar efter", search.lookingFor.join(", ")],
    ["Ålder", search.age],
    ["När", search.when],
    ["Undviker", search.avoid.join(", ")],
  ].filter(([, value]) => value);
  return (
    <p className="search-line">
      {parts.length > 0
        ? parts.map(([term, value]) => `${term}: ${value}`).join(" · ")
        : "Inga intressen för de valda typerna."}{" "}
      <Link href={settings}>Ändra</Link>
    </p>
  );
}
