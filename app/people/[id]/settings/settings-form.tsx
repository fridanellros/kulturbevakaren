"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useState,
  useTransition,
} from "react";
import { TYPE_LABELS } from "@/lib/events/type-labels";
import { EVENT_TYPES, type EventType } from "@/lib/events/types";
import { interestsFor } from "@/lib/people/free-text";
import { genitive } from "@/lib/people/names";
import type { PersonSettings } from "@/lib/people/settings";
import type { SettingsState } from "./actions";

interface Props {
  person: PersonSettings & { id: number };
  save: (previous: SettingsState, formData: FormData) => Promise<SettingsState>;
  remove: (personId: number) => Promise<void>;
}

const isType = (value: string): value is EventType =>
  (EVENT_TYPES as readonly string[]).includes(value);

/** "Bevakning": what a person follows, likes and wants to see. */
export function SettingsForm({ person, save, remove }: Props) {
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
    errors[field] && <p id={`${field}-error`}>{errors[field]}</p>;
  const invalid = (field: keyof typeof errors) =>
    errors[field]
      ? { "aria-invalid": true, "aria-describedby": `${field}-error` }
      : {};

  return (
    <main>
      <Link href={`/people/${person.id}`}>Tillbaka</Link>
      <h1>{genitive(person.name)} bevakning</h1>
      {state.status && (
        <p role="alert">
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
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startTransition(() => formAction(formData));
        }}
      >
        <input type="hidden" name="personId" value={person.id} />

        <p>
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
        </p>

        <section aria-labelledby="follows-heading">
          <h2 id="follows-heading">Följer</h2>
          <ul>
            {follows.map((name) => (
              <li key={name}>
                <input type="hidden" name="follows" value={name} />
                <button
                  type="button"
                  aria-label={`Sluta följa ${name}`}
                  onClick={() => setFollows(follows.filter((f) => f !== name))}
                >
                  {name} ×
                </button>
              </li>
            ))}
          </ul>
          <label htmlFor="follow-draft">Artist, grupp eller person</label>
          {/* Named like the list, so a name typed but not added is sent too. */}
          <input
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
          <button type="button" onClick={follow}>
            Följ
          </button>
          {error("follows")}
        </section>

        <section aria-labelledby="interests-heading">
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
          <Reading freeText={freeText} types={types} />
        </section>

        <fieldset>
          <legend>Typer</legend>
          {EVENT_TYPES.map((type) => (
            <label key={type}>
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
        </fieldset>

        <p>
          <label>
            Jag letar efter en present
            <input
              type="checkbox"
              name="gift"
              checked={gift}
              onChange={(event) => setGift(event.target.checked)}
            />
          </label>
        </p>
        {gift && (
          <p>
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
              <span>Vi visar bara evenemang efter det datumet.</span>
            )}
          </p>
        )}

        <p>Sparar och hämtar nya evenemang i bakgrunden.</p>
        <button type="submit" disabled={pending}>
          Spara
        </button>
      </form>
      <DeletePerson person={person} remove={remove} />
    </main>
  );
}

/**
 * How the app reads the free text, as it is typed (see interestsFor), and
 * which interests the types turn off.
 */
function Reading({
  freeText,
  types,
}: {
  freeText: string;
  types: EventType[];
}) {
  return (
    <section aria-labelledby="reading-heading">
      <h3 id="reading-heading">Så här tolkar appen det</h3>
      <ul>
        {interestsFor(freeText).map((interest) => (
          <li key={interest.label}>
            {interest.label}
            {!interest.types.some((type) => types.includes(type)) &&
              " (ingen av dess typer är vald)"}
          </li>
        ))}
      </ul>
    </section>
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
      <p>
        <button type="button" onClick={() => setAsking(true)}>
          Ta bort {person.name}
        </button>
      </p>
    );
  return (
    <div role="group" aria-label={`Ta bort ${person.name}?`}>
      <p>{person.name} och alla sparade evenemang försvinner.</p>
      <button
        type="button"
        disabled={pending}
        onClick={() => startRemoving(() => remove(person.id))}
      >
        Ja, ta bort
      </button>
      <button type="button" onClick={() => setAsking(false)}>
        Avbryt
      </button>
    </div>
  );
}
