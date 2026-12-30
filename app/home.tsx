import type { SignedInUser } from "@/lib/auth/session";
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
}

/** The home page's content. Person cards come in roadmap step 12, above the panel. */
export function Home({ user, signIn, signInError, lastRun }: Props) {
  return (
    <main>
      <h1>Kulturbevakaren</h1>
      {user ? (
        <>
          <p>
            Inloggad som {user.name} <SignOutButton />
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
