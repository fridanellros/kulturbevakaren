"use client";

import Link from "next/link";
import {
  startTransition,
  useEffect,
  useActionState,
  useState,
  useTransition,
} from "react";
import type { Interest } from "@/lib/events/criteria";
import { TYPE_LABELS } from "@/lib/events/type-labels";
import { EVENT_TYPES } from "@/lib/events/types";
import { interestsFor } from "@/lib/people/free-text";
import { genitive } from "@/lib/people/names";
import type { SavedSettings } from "@/lib/people/settings";
import { regionName } from "@/lib/regions";
import { personTone } from "@/lib/people/colors";
import { BackIcon } from "../../../icons";
import { FollowsField } from "../../follows-field";
import { RegionField } from "../../region-field";
import type { Suggestion } from "@/lib/llm/tasks";
import type { SettingsState } from "./actions";
import { Suggestions } from "./suggestions";

interface Props {
  person: SavedSettings;
  save: (previous: SettingsState, formData: FormData) => Promise<SettingsState>;
  remove: (personId: number) => Promise<void>;
  /** Whether the language model reads the free text when it is saved. */
  languageModel?: boolean;
  /** Suggestions for the free text and follows (with the language model). */
  suggest?: (personId: number) => Promise<Suggestion[] | null>;
  dismiss?: (personId: number, text: string) => Promise<void>;
}

/** "Bevakning": what a person follows, likes and wants to see. */
export function SettingsForm({
  person,
  save,
  remove,
  languageModel = false,
  suggest,
  dismiss,
}: Props) {
  const [follows, setFollows] = useState(person.follows);
  const [aliases, setAliases] = useState(person.followAliases);
  const [draft, setDraft] = useState("");
  const [freeText, setFreeText] = useState(person.freeText);
  const [gift, setGift] = useState(person.giftDate !== null);
  const [elsewhere, setElsewhere] = useState(person.followsElsewhere);
  const [region, setRegion] = useState<string>(person.region);
  // Whether anything differs from what is saved. Nothing is saved until
  // Spara is pressed, so the page says so, and asks before leaving.
  const [dirty, setDirty] = useState(false);
  const changeFollows = (next: string[]) => {
    setFollows(next);
    setDirty(true);
  };
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const [state, formAction, pending] = useActionState(
    async (previous: SettingsState, formData: FormData) => {
      const next = await save(previous, formData);
      if (next.values) {
        setFollows(next.values.follows.filter(Boolean));
        setDraft("");
        setFreeText(next.values.freeText ?? "");
        setGift(next.values.gift === "on");
        setElsewhere(next.values.followsElsewhere === "on");
        setRegion(next.values.region ?? person.region);
      }
      return next;
    },
    {},
  );
  const { errors = {}, values } = state;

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
            onClick={(event) => {
              if (dirty && !window.confirm("Lämna utan att spara ändringarna?"))
                event.preventDefault();
            }}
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
        onChange={() => setDirty(true)}
      >
        <div className={dirty ? "save-bar save-bar-dirty" : "save-bar"}>
          <p role="status">{dirty ? "Osparade ändringar" : "Allt är sparat"}</p>
          <button
            type="submit"
            className={dirty ? "button" : "button button-outline"}
            disabled={pending}
          >
            Spara
          </button>
        </div>
        <p className="hint">Sparar och hämtar nya evenemang i bakgrunden.</p>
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
        <div className="field">
          <label htmlFor="birthYear">Födelseår (frivilligt)</label>
          <input
            id="birthYear"
            name="birthYear"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            defaultValue={
              values?.birthYear ?? person.birthYear?.toString() ?? ""
            }
            {...invalid("birthYear")}
          />
          {error("birthYear") ?? (
            <span className="hint">
              Evenemang med högre åldersgräns visas bara om personen följer
              artisten, och då med åldersgränsen utskriven.
            </span>
          )}
        </div>

        <RegionField
          value={region}
          onChange={setRegion}
          error={error("region")}
        />

        <FollowsField
          follows={follows}
          onChange={changeFollows}
          saved={person.follows}
          aliases={aliases}
          onAliasesChange={(next) => {
            setAliases(next);
            setDirty(true);
          }}
          draft={draft}
          onDraftChange={setDraft}
          error={error("follows")}
        />

        <div className="panel">
          <label className="switch-row">
            Visa även utanför {regionName(region)}
            <input
              type="checkbox"
              name="followsElsewhere"
              checked={elsewhere}
              onChange={(event) => setElsewhere(event.target.checked)}
            />
          </label>
          <span className="hint">
            Konserter och föreställningar med artister personen följer, i resten
            av Sverige och Norden. Visas för sig.
          </span>
        </div>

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
            />
          ) : (
            <Reading freeText={freeText} />
          )}
        </section>

        {languageModel && suggest && dismiss && (
          <Suggestions
            personId={person.id}
            suggest={suggest}
            dismiss={dismiss}
            onAccept={(suggestion) => {
              if (suggestion.kind === "follow") {
                if (!follows.includes(suggestion.text))
                  changeFollows([...follows, suggestion.text]);
              } else {
                setFreeText((text) =>
                  text.trim()
                    ? `${text.trim()}, ${suggestion.text}`
                    : suggestion.text,
                );
                setDirty(true);
              }
            }}
          />
        )}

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
      </form>
      {/* The user's own person would only come back: it cannot be deleted. */}
      {!person.isSelf && <DeletePerson person={person} remove={remove} />}
    </main>
  );
}

/**
 * How the app reads the free text without the language model, as it is
 * typed (see interestsFor).
 */
function Reading({ freeText }: { freeText: string }) {
  return (
    <section aria-labelledby="reading-heading" className="panel">
      <h3 id="reading-heading">Så här tolkar appen det</h3>
      <Interests interests={interestsFor(freeText)} />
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
}: {
  person: SavedSettings;
  changed: boolean;
}) {
  const rows = [
    ["Ålder", reading.age],
    ["När", reading.when],
    ["Inte", typeNames(reading.skipTypes ?? [])],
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
          <Interests interests={interests} />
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

/** The types' names in lower case, as in a sentence. */
const typeNames = (types: readonly string[]) =>
  EVENT_TYPES.filter((type) => types.includes(type))
    .map((type) => TYPE_LABELS[type].toLocaleLowerCase("sv"))
    .join(", ");

/**
 * The interests' labels, each with its types unless it covers every type
 * (as the reading without the language model does).
 */
function Interests({ interests }: { interests: Interest[] }) {
  return interests.length === 0 ? (
    <p className="muted">Inga intressen ännu.</p>
  ) : (
    <ul className="chips">
      {interests.map((interest) => (
        <li key={interest.label}>
          {interest.label}
          {interest.types.length < EVENT_TYPES.length && (
            <span className="muted"> ({typeNames(interest.types)})</span>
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
