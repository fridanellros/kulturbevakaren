/**
 * The home regions a person can choose. In their home region every kind of
 * event matches; elsewhere only follows, with "Visa även utanför" on.
 * The first is the default.
 */
export const HOME_REGIONS = [
  { id: "stockholm", name: "Stor-Stockholm" },
  { id: "goteborg", name: "Göteborgsregionen" },
] as const;

export type HomeRegion = (typeof HOME_REGIONS)[number]["id"];

export const DEFAULT_REGION: HomeRegion = HOME_REGIONS[0].id;

/** The regions of sources outside the home regions: follows only. */
const OTHER_REGIONS: Record<string, string> = {
  sverige: "Sverige",
  norden: "Norden",
};

export function isHomeRegion(id: string): id is HomeRegion {
  return HOME_REGIONS.some((region) => region.id === id);
}

/** A region's id as a place in a sentence: "goteborg" as "Göteborgsregionen". */
export function regionName(id: string): string {
  const home = HOME_REGIONS.find((region) => region.id === id);
  if (home) return home.name;
  return Object.hasOwn(OTHER_REGIONS, id)
    ? (OTHER_REGIONS[id] as string)
    : id.charAt(0).toUpperCase() + id.slice(1);
}
