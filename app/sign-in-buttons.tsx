"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

/** Sends the user to Google, and back to the home page afterwards. */
export function SignInButton() {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signIn.social({
          provider: "google",
          callbackURL: "/",
        });
      }}
    >
      Logga in med Google
    </button>
  );
}

/** Ends the session and renders the page again, now signed out. */
export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="button button-outline button-small"
      onClick={async () => {
        await authClient.signOut();
        router.refresh();
      }}
    >
      Logga ut
    </button>
  );
}
