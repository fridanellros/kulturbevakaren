"use client";

import type { ReactNode } from "react";
import { CloseIcon } from "../icons";

interface Props {
  follows: string[];
  onChange: (follows: string[]) => void;
  /** The name being typed, before it is added. */
  draft: string;
  onDraftChange: (draft: string) => void;
  /** The error under the field, if any. */
  error?: ReactNode;
  /** The names already saved; others are marked as not saved yet. */
  saved?: string[];
}

/**
 * "Följer": the names a person follows, as chips that can be removed, and a
 * field to add one. Each is sent as a "follows" field; so is a name typed
 * but not added, so it is not lost.
 */
export function FollowsField({
  follows,
  onChange,
  draft,
  onDraftChange,
  error,
  saved,
}: Props) {
  const add = () => {
    const name = draft.trim();
    if (name && !follows.some((f) => f.toLowerCase() === name.toLowerCase()))
      onChange([...follows, name]);
    onDraftChange("");
  };

  return (
    <section aria-labelledby="follows-heading" className="settings-section">
      <h2 id="follows-heading">Följer</h2>
      <ul className="chips">
        {follows.map((name) => {
          const unsaved = saved !== undefined && !saved.includes(name);
          return (
            <li key={name}>
              <input type="hidden" name="follows" value={name} />
              <button
                type="button"
                className={unsaved ? "chip chip-unsaved" : "chip chip-on"}
                aria-label={`Sluta följa ${name}`}
                onClick={() => onChange(follows.filter((f) => f !== name))}
              >
                {name}
                <CloseIcon />
              </button>
              {unsaved && <span className="chip-note">inte sparad</span>}
            </li>
          );
        })}
      </ul>
      <label htmlFor="follow-draft" className="hint">
        Artist, grupp eller person
      </label>
      <div className="follow-add">
        <input
          className="input"
          id="follow-draft"
          name="follows"
          value={draft}
          maxLength={100}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          {...(error
            ? { "aria-invalid": true, "aria-describedby": "follows-error" }
            : {})}
        />
        <button type="button" className="button button-small" onClick={add}>
          Följ
        </button>
      </div>
      {error}
    </section>
  );
}
