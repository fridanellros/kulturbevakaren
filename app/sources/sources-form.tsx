"use client";

import Link from "next/link";
import { useTransition } from "react";
import { regionName } from "@/lib/regions";
import { BackIcon } from "../icons";

interface SourceChoice {
  id: string;
  name: string;
  /** The region its events are in; a national source has none. */
  region?: string;
}

interface Props {
  sources: SourceChoice[];
  switchedOff: string[];
  /** Saves the sources that are on (a Server Action), then goes home. */
  save: (formData: FormData) => Promise<void>;
}

/** "Källor": the account's sources by region, each with a switch. */
export function SourcesForm({ sources, switchedOff, save }: Props) {
  const [pending, startSaving] = useTransition();
  const regions = [...new Set(sources.map((s) => s.region ?? "sverige"))];

  return (
    <main>
      <header className="page-header">
        <div className="page-header-bar">
          <Link className="icon-button" href="/" aria-label="Tillbaka">
            <BackIcon />
          </Link>
        </div>
        <h1>Källor</h1>
        <p>
          Var evenemangen hämtas från, för alla dina personer. Alla är på från
          början.
        </p>
      </header>
      {/* Submitted by hand: React resets a form after its action. */}
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startSaving(() => save(formData));
        }}
      >
        {regions.map((region) => (
          <fieldset key={region} className="panel">
            <legend>{regionName(region)}</legend>
            {sources
              .filter((source) => (source.region ?? "sverige") === region)
              .map((source) => (
                <label key={source.id} className="switch-row">
                  {source.name}
                  <input
                    type="checkbox"
                    name="on"
                    value={source.id}
                    defaultChecked={!switchedOff.includes(source.id)}
                  />
                </label>
              ))}
          </fieldset>
        ))}
        <button type="submit" className="button" disabled={pending}>
          Spara
        </button>
      </form>
    </main>
  );
}
