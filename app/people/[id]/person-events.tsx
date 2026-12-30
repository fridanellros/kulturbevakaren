import Link from "next/link";
import { genitive } from "@/lib/people/names";
import type { EventCard, PersonEventsView } from "@/lib/people/person-events";
import { MarkViewed } from "./mark-viewed";

interface Props {
  view: PersonEventsView;
  tab: "alla" | "sparade";
  toggleSaved: (formData: FormData) => Promise<void>;
  markViewed: (personId: number) => Promise<void>;
}

/** "Evenemang för …": the person's events, by why they match, with a star each. */
export function PersonEvents({ view, tab, toggleSaved, markViewed }: Props) {
  const { person } = view;
  const shown = (cards: EventCard[]) =>
    tab === "sparade" ? cards.filter((card) => card.saved) : cards;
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
  ].filter((group) => group.cards.length > 0);
  const base = `/people/${person.id}`;

  return (
    <main>
      <MarkViewed personId={person.id} markViewed={markViewed} />
      <Link href="/">Tillbaka</Link>
      <Link
        href={`${base}/settings`}
        aria-label={`Ändra bevakning för ${person.name}`}
      >
        ⚙
      </Link>
      <h1>Evenemang för {person.name}</h1>
      <nav aria-label="Visa">
        <Link href={base} aria-current={tab === "alla" ? "page" : undefined}>
          Alla
        </Link>{" "}
        <Link
          href={`${base}?visa=sparade`}
          aria-current={tab === "sparade" ? "page" : undefined}
        >
          Sparade
        </Link>
      </nav>
      {groups.length === 0 && (
        <p>
          {tab === "sparade"
            ? "Inget sparat än. Tryck på stjärnan vid ett evenemang så hamnar det här."
            : "Inga evenemang än. De dyker upp efter nästa hämtning."}
        </p>
      )}
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`${group.id}-heading`}>
          <h2 id={`${group.id}-heading`}>{group.title}</h2>
          {group.cards.map((card) => (
            <article key={card.eventId}>
              <p>
                <span>{Number(card.date.slice(8, 10))}</span>
                <span>{MONTHS[Number(card.date.slice(5, 7)) - 1]}</span>
              </p>
              <h3>
                {card.url ? <a href={card.url}>{card.title}</a> : card.title}
              </h3>
              {card.venueName && <p>{card.venueName}</p>}
              <p>{card.why}</p>
              <form action={toggleSaved}>
                <input type="hidden" name="personId" value={person.id} />
                <input type="hidden" name="eventId" value={card.eventId} />
                <input type="hidden" name="saved" value={String(!card.saved)} />
                <button
                  type="submit"
                  aria-pressed={card.saved}
                  aria-label={
                    card.saved
                      ? `Ta bort ${card.title} från sparade`
                      : `Spara ${card.title}`
                  }
                >
                  {card.saved ? "★" : "☆"}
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
