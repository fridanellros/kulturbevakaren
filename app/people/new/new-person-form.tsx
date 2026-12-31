"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import { BackIcon } from "../../icons";
import { DEFAULT_REGION } from "@/lib/regions";
import { FollowsField } from "../follows-field";
import { RegionField } from "../region-field";
import type { NewPersonState } from "./actions";

interface Props {
  createPerson: (
    previous: NewPersonState,
    formData: FormData,
  ) => Promise<NewPersonState>;
  /** Whether the language model reads the free text. */
  languageModel?: boolean;
}

/**
 * The "Ny person" screen: name, gift mode, follows and free text, starting
 * from the template (PERSON_TEMPLATE), which can all be changed.
 */
export function NewPersonForm({ createPerson, languageModel = false }: Props) {
  const [gift, setGift] = useState(false);
  const [follows, setFollows] = useState(PERSON_TEMPLATE.follows);
  const [draft, setDraft] = useState("");
  const [region, setRegion] = useState<string>(DEFAULT_REGION);
  const [state, formAction, pending] = useActionState(
    async (previous: NewPersonState, formData: FormData) => {
      const next = await createPerson(previous, formData);
      // React empties the form after a submit; keep gift mode as it was sent.
      if (next.values) {
        setGift(next.values.gift === "on");
        setFollows(next.values.follows?.filter(Boolean) ?? []);
        setDraft("");
        setRegion(next.values.region ?? DEFAULT_REGION);
      }
      return next;
    },
    {},
  );
  const { errors = {}, values = {} } = state;

  const errorProps = (field: keyof typeof errors) =>
    errors[field]
      ? { "aria-invalid": true, "aria-describedby": `${field}-error` }
      : {};
  const error = (field: keyof typeof errors) =>
    errors[field] && (
      <p id={`${field}-error`} className="error">
        {errors[field]}
      </p>
    );

  return (
    <main>
      <header className="page-header">
        <div className="page-header-bar">
          <Link className="icon-button" href="/" aria-label="Tillbaka">
            <BackIcon />
          </Link>
        </div>
        <h1>Vem vill du bevaka åt?</h1>
      </header>
      {state.status === "unauthorized" && (
        <p role="alert" className="alert">
          Du behöver logga in igen.
        </p>
      )}
      <form action={formAction} className="form">
        <div className="field">
          <label htmlFor="name">Namn</label>
          <input
            id="name"
            name="name"
            required
            maxLength={60}
            defaultValue={values.name}
            {...errorProps("name")}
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
            defaultValue={values.birthYear ?? ""}
            {...errorProps("birthYear")}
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
                defaultValue={values.giftDate}
                {...errorProps("giftDate")}
              />
              {error("giftDate") ?? (
                <span className="hint">
                  Vi visar bara evenemang efter det datumet.
                </span>
              )}
            </div>
          )}
        </div>
        <FollowsField
          follows={follows}
          onChange={setFollows}
          draft={draft}
          onDraftChange={setDraft}
          error={error("follows")}
        />
        <div className="field">
          <label htmlFor="freeText">Vad tycker personen om?</label>
          <textarea
            id="freeText"
            name="freeText"
            rows={4}
            maxLength={2000}
            defaultValue={values.freeText ?? PERSON_TEMPLATE.freeText}
            {...errorProps("freeText")}
            aria-describedby={
              errors.freeText ? "freeText-hint freeText-error" : "freeText-hint"
            }
          />
          {/* Without the language model: see interestsFromFreeText. */}
          <span id="freeText-hint" className="hint">
            {languageModel
              ? "Skriv fritt, t.ex. Storband och jazz, gärna helger. Inget läskigt."
              : "Skriv ord eller fraser med kommatecken emellan, t.ex. jazz, barnteater."}{" "}
            Tomt ger inga intressen, bara de du följer.
          </span>
          {error("freeText")}
        </div>
        <p className="hint">Bara du ser den här personen och dess evenemang.</p>
        <button type="submit" className="button" disabled={pending}>
          Skapa bevakning
        </button>
      </form>
    </main>
  );
}
