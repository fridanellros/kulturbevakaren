import { HOME_REGIONS } from "@/lib/regions";

interface Props {
  value: string;
  onChange: (region: string) => void;
  error?: React.ReactNode;
}

/** The person's home region: where every kind of event is shown. */
export function RegionField({ value, onChange, error }: Props) {
  return (
    <div className="field">
      <label htmlFor="region">Område</label>
      <select
        id="region"
        name="region"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...(error
          ? { "aria-invalid": true, "aria-describedby": "region-error" }
          : {})}
      >
        {HOME_REGIONS.map((region) => (
          <option key={region.id} value={region.id}>
            {region.name}
          </option>
        ))}
      </select>
      {error ?? (
        <span className="hint">
          Här visas allt som passar personen. På andra orter bara artister
          personen följer.
        </span>
      )}
    </div>
  );
}
