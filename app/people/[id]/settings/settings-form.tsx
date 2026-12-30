"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useState,
  useTransition,
} from "react";
import type { Interest } from "@/lib/events/criteria";
import { TYPE_LABELS } from "@/lib/events/type-labels";
import { EVENT_TYPES, type EventType } from "@/lib/events/types";
import { interestsFor } from "@/lib/people/free-text";
import { genitive } from "@/lib/people/names";
import type { SavedSettings } from "@/lib/people/settings";
import { personTone } from "@/lib/people/colors";
import { BackIcon, CloseIcon } from "../../../icons";
import type { SettingsState } from "./actions";

interface Props {
  person: SavedSettings;
  save: (previous: SettingsState, formData: FormData) => Promise<SettingsState>;
  remove: (personId: number) => Promise<void>;
  /** Whether the language model reads the free text when it is saved. */
  languageModel?: boolean;
}

const isType = (value: string): value is EventType =>
  (EVENT_TYPES as readonly string[]).includes(value);

/** "Bevakning": what a person follows, likes and wants to see. */
export function SettingsForm({
  person,
  save,
  remove,
  languageModel = false,
}: Props) {
  const [follows, setFollows] = useState(person.follows);
  const [draft, setDraft] = useState("");
  const [types, setTypes] = useState<EventType[]>(person.types);
  const [freeText, setFreeText] = useState(person.freeText);
  const [gift, setGift] = useState(person.giftDate !== null);

  const [state, formAction, pending] = useActionState(
    async (previous: SettingsState, formData: FormData) => {
      const next = await save(previous, formData);
      if (next.values) {
        setFollows(next.values.follows.filter(Boolean));
        setDraft("");
        setTypes(next.values.types.filter(isType));
        setFreeText(next.values.freeText ?? "");
        setGift(next.values.gift === "on");
      }
      return next;
    },
    {},
  );
  const { errors = {}, values } = state;

  const follow = () => {
    const name = draft.trim();
    if (name && !follows.some((f) => f.toLowerCase() === name.toLowerCase()))
      setFollows([...follows, name]);
    setDraft("");
  };
  const toggleType = (type: EventType) =>
    setTypes(
      types.includes(type) ? types.filter((t) => t !== type) : [...types, type],
    );
  const error = (field: keyof typeof errors) =>
    errors[field] && (
      <p id={`${field}-error`} className="error">
        {errors[field]}
      </p>
    );
  const invalid = (field: keyof typeof errors) =>
    errors[field]
      ? { "aria-invalid": true, "aria-describedby": `${field}-error` }
      : {};

  return (
    <main>
      <header className={`page-header ${personTone(person.id)}`}>
        <div className="page-header-bar">
          <Link
            className="icon-button"
            href={`/people/${person.id}`}
            aria-label="Tillbaka"
          >
            <BackIcon />
          </Link>
        </div>
        <h1>{genitive(person.name)} bevakning</h1>
      </header>
      {state.status && (
        <p role="alert" className="alert">
          {state.status === "unauthorized"
            ? "Du behöver logga in igen."
            : "Personen finns inte längre."}
        </p>
      )}
      {/*
        Submitted by hand, not with action=: React resets a form after its
        action, which would set the type switches back to their HTML defaults.
        The form needs JavaScript anyway, for the follows.
      */}
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startTransition(() => formAction(formData));
        }}
      >
        <input type="hidden" name="personId" value={person.id} />

        <div className="field">
          <label htmlFor="name">Namn</label>
          <input
            id="name"
            name="name"
            required
            maxLength={60}
            defaultValue={values?.name ?? person.name}
            {...invalid("name")}
          />
          {error("name")}
        </div>

        <section aria-labelledby="follows-heading" className="settings-section">
          <h2 id="follows-heading">Följer</h2>
          <ul className="chips">
            {follows.map((name) => (
              <li key={name}>
                <input type="hidden" name="follows" value={name} />
                <button
                  type="button"
                  className="chip chip-on"
                  aria-label={`Sluta följa ${name}`}
                  onClick={() => setFollows(follows.filter((f) => f !== name))}
                >
                  {name}
                  <CloseIcon />
                </button>
              </li>
            ))}
          </ul>
          <label htmlFor="follow-draft" className="hint">
            Artist, grupp eller person
          </label>
          <div className="follow-add">
            {/* Named like the list, so a name typed but not added is sent too. */}
            <input
              className="input"
              id="follow-draft"
              name="follows"
              value={draft}
              maxLength={100}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  follow();
                }
              }}
              {...invalid("follows")}
            />
            <button
              type="button"
              className="button button-small"
              onClick={follow}
            >
              Följ
            </button>
          </div>
          {error("follows")}
        </section>

        <section
          aria-labelledby="interests-heading"
          className="settings-section field"
        >
          <h2 id="interests-heading">Intressen</h2>
          <label htmlFor="freeText">Vad tycker personen om?</label>
          <textarea
            id="freeText"
            name="freeText"
            rows={4}
            maxLength={2000}
            value={freeText}
            onChange={(event) => setFreeText(event.target.value)}
            {...invalid("freeText")}
          />
          {error("freeText")}
          {languageModel ? (
            <SavedReading
              person={person}
              changed={freeText.trim() !== person.freeText}
              types={types}
            />
          ) : (
            <Reading freeText={freeText} types={types} />
          )}
        </section>

        <fieldset>
          <legend>Typer</legend>
          <div className="chips">
            {EVENT_TYPES.map((type) => (
              <label key={type} className="chip">
                <input
                  type="checkbox"
                  name="types"
                  value={type}
                  checked={types.includes(type)}
                  onChange={() => toggleType(type)}
                />
                {TYPE_LABELS[type]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="panel">
          <label className="switch-row">
            Jag letar efter en present
            <input
              type="checkbox"
              name="gift"
              checked={gift}
              onChange={(event) => setGift(event.target.checked)}
            />
          </label>
          {gift && (
            <div className="field">
              <label htmlFor="giftDate">Ges bort den</label>
              <input
                id="giftDate"
                name="giftDate"
                type="date"
                required
                defaultValue={values?.giftDate ?? person.giftDate ?? undefined}
                {...invalid("giftDate")}
              />
              {error("giftDate") ?? (
                <span className="hint">
                  Vi visar bara evenemang efter det datumet.
                </span>
              )}
            </div>
          )}
        </div>

        <p className="hint">Sparar och hämtar nya evenemang i bakgrunden.</p>
        <button type="submit" className="button" disabled={pending}>
          Spara
        </button>
      </form>
      <DeletePerson person={person} remove={remove} />
    </main>
  );
}

/**
 * How the app reads the free text without the language model, as it is
 * typed (see interestsFor), and which interests the types turn off.
 */
function Reading({
  freeText,
  types,
}: {
  freeText: string;
  types: EventType[];
}) {
  return (
    <section aria-labelledby="reading-heading" className="panel">
      <h3 id="reading-heading">Så här tolkar appen det</h3>
      <Interests interests={interestsFor(freeText)} types={types} />
    </section>
  );
}

/**
 * How the free text was read when it was last saved. The language model
 * reads it only on saving, so a changed text is shown as such.
 */
function SavedReading({
  person: { interests, reading },
  changed,
  types,
}: {
  person: SavedSettings;
  changed: boolean;
  types: EventType[];
}) {
  const rows = [
    ["Ålder", reading.age],
    ["När", reading.when],
    ["Undviker", reading.avoid.join(", ")],
  ].filter(([, value]) => value);
  return (
    <section aria-labelledby="reading-heading" className="panel">
      <h3 id="reading-heading">Så här tolkar appen det</h3>
      {changed && <p className="hint">Tolkas på nytt när du sparar.</p>}
      {reading.by === "rules" && (
        <p className="hint">
          Tolkat utan språkmodell: varje fras mellan kommatecken blir ett
          intresse.
        </p>
      )}
      <dl className="reading">
        <dt>Letar efter</dt>
        <dd>
          <Interests interests={interests} types={types} />
        </dd>
        {rows.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt> <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The interests' labels, marking those the types turn off. */
function Interests({
  interests,
  types,
}: {
  interests: Interest[];
  types: EventType[];
}) {
  return (
    <ul className="chips">
      {interests.map((interest) => (
        <li key={interest.label}>
          {interest.label}
          {!interest.types.some((type) => types.includes(type)) && (
            <span className="muted"> (ingen av dess typer är vald)</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** "Ta bort": asks once before the person and their saved events are gone. */
function DeletePerson({
  person,
  remove,
}: {
  person: { id: number; name: string };
  remove: (personId: number) => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [pending, startRemoving] = useTransition();
  if (!asking)
    return (
      <div className="danger-zone">
        <button
          type="button"
          className="button button-outline button-small"
          onClick={() => setAsking(true)}
        >
          Ta bort {person.name}
        </button>
      </div>
    );
  return (
    <div
      role="group"
      aria-label={`Ta bort ${person.name}?`}
      className="danger-zone"
    >
      <p>{person.name} och alla sparade evenemang försvinner.</p>
      <div className="row">
        <button
          type="button"
          className="button button-small button-danger"
          disabled={pending}
          onClick={() => startRemoving(() => remove(person.id))}
        >
          Ja, ta bort
        </button>
        <button
          type="button"
          className="button button-outline button-small"
          onClick={() => setAsking(false)}
        >
          Avbryt
        </button>
      </div>
    </div>
  );
}
