import type { SignedInUser } from "@/lib/auth/session";
import Link from "next/link";
import type { PersonSummary } from "@/lib/people/people";
import type { FetchRunView } from "@/lib/jobs/fetch-runs";
import { fetchEventsNow } from "./actions";
import { FetchPanel } from "./fetch-panel";
import { SignInButton, SignOutButton } from "./sign-in-buttons";

interface Props {
  user: SignedInUser | null;
  /** off: the server lacks a sign-in setting (see /api/health). */
  signIn: "on" | "off";
  /** Set by Better Auth when a sign-in was refused or failed. */
  signInError?: string;
  lastRun: FetchRunView | null | "unavailable";
  /** The signed-in user's people. */
  people?: PersonSummary[];
}

/** The home page's content: a card per person, then the fetch panel. */
export function Home({
  user,
  signIn,
  signInError,
  lastRun,
  people = [],
}: Props) {
  return (
    <main>
      <h1>Kulturbevakaren</h1>
      {user ? (
        <>
          <p>
            Inloggad som {user.name} <SignOutButton />
          </p>
          {people.length === 0 && (
            <p>Lägg till den första personen du vill bevaka åt.</p>
          )}
          {people.map((person) => (
            <article key={person.id}>
              <h2>
                <Link href={`/people/${person.id}`}>{person.name}</Link>
              </h2>
              <p>{summary(person)}</p>
              <p>{news(person.newEvents)}</p>
              <Link
                href={`/people/${person.id}/settings`}
                aria-label={`Ändra bevakning för ${person.name}`}
              >
                ⚙
              </Link>
            </article>
          ))}
          <p>
            <Link href="/people/new">Lägg till person</Link>
          </p>
          <FetchPanel lastRun={lastRun} fetchNow={fetchEventsNow} />
        </>
      ) : (
        <>
          {signInError && (
            <p role="alert">
              Inloggningen gick inte. Kontot kanske inte finns med bland dem som
              får logga in.
            </p>
          )}
          {signIn === "on" ? (
            <SignInButton />
          ) : (
            <p>Inloggningen är avstängd.</p>
          )}
        </>
      )}
    </main>
  );
}

const dayAndMonth = new Intl.DateTimeFormat("sv-SE", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** One line under the name: the gift date, or what the person is watched for. */
function summary(person: PersonSummary): string {
  if (person.giftDate)
    return `Present till ${dayAndMonth.format(new Date(`${person.giftDate}T00:00:00Z`))}`;
  return [...person.follows, ...person.interests].join(", ");
}

function news(count: number): string {
  if (count === 0) return "Inget nytt";
  return count === 1 ? "1 nytt evenemang" : `${count} nya evenemang`;
}
