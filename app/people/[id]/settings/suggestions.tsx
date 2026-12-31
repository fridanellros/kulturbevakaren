"use client";

import { useState } from "react";
import type { Suggestion } from "@/lib/llm/tasks";

interface Props {
  personId: number;
  suggest: (personId: number) => Promise<Suggestion[] | null>;
  dismiss: (personId: number, text: string) => Promise<void>;
  /** Puts an accepted suggestion in the form, as a change to save. */
  onAccept: (suggestion: Suggestion) => void;
}

const HEADINGS = {
  more: "Mer av det du gillar",
  new: "Något nytt",
} as const;

/**
 * "Förslag": suggestions for the free text and the follows, from what the
 * person wrote and starred and from what is nearby, asked for only when the
 * button is pressed. Each says what it is built on; nothing changes until
 * it is accepted and the settings are saved. One turned down is not offered
 * again.
 */
export function Suggestions({ personId, suggest, dismiss, onAccept }: Props) {
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const ask = async () => {
    setPending(true);
    setFailed(false);
    try {
      setSuggestions((await suggest(personId)) ?? []);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };
  const without = (text: string) =>
    setSuggestions((all) => (all ?? []).filter((s) => s.text !== text));

  return (
    <section aria-labelledby="suggestions-heading" className="settings-section">
      <h2 id="suggestions-heading">Förslag</h2>
      <p className="hint">
        Från det du skrivit och stjärnmärkt, och från annat i närheten. Inget
        ändras förrän du lägger till det och sparar.
      </p>
      <button
        type="button"
        className="button button-small button-outline"
        onClick={ask}
        disabled={pending}
      >
        {pending ? "Tänker …" : "Ge förslag"}
      </button>
      {failed && (
        <p className="hint">Inga förslag just nu. Försök igen senare.</p>
      )}
      {suggestions?.length === 0 && (
        <p className="hint">Inga förslag just nu.</p>
      )}
      {(["more", "new"] as const).map((direction) => {
        const some = (suggestions ?? []).filter(
          (s) => s.direction === direction,
        );
        if (some.length === 0) return null;
        return (
          <div key={direction}>
            <h3>{HEADINGS[direction]}</h3>
            <ul className="suggestions">
              {some.map((suggestion) => (
                <li key={suggestion.text}>
                  <p>
                    <strong>{suggestion.text}</strong>{" "}
                    <span className="hint">
                      ({suggestion.kind === "follow" ? "följ" : "intresse"})
                    </span>
                  </p>
                  <p className="hint">{suggestion.why}</p>
                  <button
                    type="button"
                    className="button button-small"
                    aria-label={`Lägg till ${suggestion.text}`}
                    onClick={() => {
                      onAccept(suggestion);
                      without(suggestion.text);
                    }}
                  >
                    Lägg till
                  </button>{" "}
                  <button
                    type="button"
                    className="button button-small button-outline"
                    aria-label={`Nej tack till ${suggestion.text}`}
                    onClick={async () => {
                      without(suggestion.text);
                      await dismiss(personId, suggestion.text);
                    }}
                  >
                    Nej tack
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
