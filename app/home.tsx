import type { SignedInUser } from "@/lib/auth/session";
import Link from "next/link";
import type { PersonSummary } from "@/lib/people/people";
import type { FetchRunView } from "@/lib/jobs/fetch-runs";
import { personTone } from "@/lib/people/colors";
import { fetchEventsNow } from "./actions";
import { GearIcon, PlusIcon } from "./icons";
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
    <main className={user ? undefined : "signed-out"}>
      <h1>Kulturbevakaren</h1>
      {user ? (
        <>
          <p className="account">
            <span>Inloggad som {user.name}</span> <SignOutButton />
          </p>
          <div className="people">
            {people.length === 0 && (
              <p>Lägg till den första personen du vill bevaka åt.</p>
            )}
            {people.map((person) => (
              <article
                key={person.id}
                className={`person-card ${personTone(person.id)}`}
              >
                <h2>
                  <Link href={`/people/${person.id}`}>{person.name}</Link>
                  {person.isSelf && <span className="you">Du</span>}
                </h2>
                <p>{summary(person)}</p>
                <p className="news">
                  {person.newEvents > 0 ? (
                    <Link href={`/people/${person.id}?visa=nya`}>
                      {news(person.newEvents)}
                    </Link>
                  ) : (
                    news(person.newEvents)
                  )}
                </p>
                <Link
                  className="gear"
                  href={`/people/${person.id}/settings`}
                  aria-label={`Ändra bevakning för ${person.name}`}
                >
                  <GearIcon />
                </Link>
              </article>
            ))}
            <Link className="button button-outline" href="/people/new">
              <PlusIcon />
              Lägg till person
            </Link>
          </div>
          <FetchPanel lastRun={lastRun} fetchNow={fetchEventsNow} />
        </>
      ) : (
        <>
          {signInError && (
            <p role="alert" className="alert">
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
