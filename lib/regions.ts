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

/** Lower case, without accents or other characters: "GÖTEBORG" as "goteborg". */
const plain = (text: string) =>
  text
    .toLocaleLowerCase("sv")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The municipalities of Stockholm County, and places named on their own. */
const STOCKHOLM = [
  "Botkyrka",
  "Danderyd",
  "Ekerö",
  "Haninge",
  "Huddinge",
  "Järfälla",
  "Lidingö",
  "Nacka",
  "Norrtälje",
  "Nykvarn",
  "Nynäshamn",
  "Salem",
  "Sigtuna",
  "Sollentuna",
  "Solna",
  "Stockholm",
  "Sundbyberg",
  "Södertälje",
  "Tyresö",
  "Täby",
  "Upplands-Bro",
  "Upplands Väsby",
  "Vallentuna",
  "Vaxholm",
  "Värmdö",
  "Österåker",
  "Järna",
  "Kista",
  "Märsta",
  "Åkersberga",
];

/** The 13 municipalities of Göteborgsregionen, and Gothenburg in English. */
const GOTEBORG = [
  "Ale",
  "Alingsås",
  "Göteborg",
  "Gothenburg",
  "Härryda",
  "Mölnlycke",
  "Kungsbacka",
  "Kungälv",
  "Lerum",
  "Lilla Edet",
  "Mölndal",
  "Partille",
  "Stenungsund",
  "Tjörn",
  "Öckerö",
];

/** Cities in the other Nordic countries, in the languages pages use. */
const NORDEN = [
  "Oslo",
  "Bergen",
  "Trondheim",
  "Stavanger",
  "Tromsø",
  "Bodø",
  "Narvik",
  "Lillehammer",
  "Drammen",
  "Fredrikstad",
  "Kristiansand",
  "Kongsvinger",
  "Köpenhamn",
  "København",
  "Copenhagen",
  "Aarhus",
  "Århus",
  "Odense",
  "Aalborg",
  "Helsingfors",
  "Helsinki",
  "Tammerfors",
  "Tampere",
  "Åbo",
  "Turku",
  "Reykjavik",
  "Reykjavík",
];

const REGION_OF = new Map<string, string>([
  ...STOCKHOLM.map((city) => [plain(city), "stockholm"] as const),
  ...GOTEBORG.map((city) => [plain(city), "goteborg"] as const),
  ...NORDEN.map((city) => [plain(city), "norden"] as const),
]);

/**
 * The region of a city, for national sources that give each event's town: a
 * municipality of a home region is in it, a known Nordic city in Norden, and
 * anything else in Sverige (a follow from elsewhere, either way).
 */
export function regionOfCity(city: string): string {
  // Swedish never writes ø or æ: Norwegian or Danish ("Køpenhamn").
  return (
    REGION_OF.get(plain(city)) ?? (/[øæ]/i.test(city) ? "norden" : "sverige")
  );
}
