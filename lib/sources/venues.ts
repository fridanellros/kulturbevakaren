import { EVENT_TYPES } from "@/lib/events/types";
import type { Venue } from "./venue";

/**
 * The venues read by the general venue source (lib/sources/venue.ts), with
 * their region, and example links of each site's shape for the tests. Each
 * was checked for terms and robots.txt (docs/source-research.md): facts only,
 * read at most twice a week. Big stages outside the home regions match only
 * follows.
 */
export const VENUES: {
  venue: Venue;
  region: string;
  examples: { events: string[]; skipped?: string[] };
}[] = [
  {
    venue: {
      id: "stockholm-live",
      name: "Stockholm Live",
      city: "Stockholm",
      site: "https://stockholmlive.com",
      // Avicii Arena, Strawberry Arena, Tele2 Arena, Hovet, Annexet.
      links: { wordpress: "events" },
      types: ["concert"],
      kinds: [{ pattern: /\/humor-samtal\//, types: ["stand-up"] }],
      skip: /\/(sport|annat)\/|\/en\//,
    },
    region: "stockholm",
    examples: {
      events: ["https://stockholmlive.com/evenemang/musik-show/kasino/"],
      skipped: ["https://stockholmlive.com/evenemang/sport/aik-hockey/"],
    },
  },
  {
    venue: {
      id: "pustervik",
      name: "Pustervik",
      city: "Göteborg",
      site: "https://www.pustervik.nu",
      links: { lists: ["/"], pattern: /\/evenemang\/[a-z0-9-]+/ },
      types: ["concert"],
    },
    region: "goteborg",
    examples: { events: ["/evenemang/shitkid-the-rock-opera"] },
  },
  {
    venue: {
      id: "goteborgs-symfoniker",
      name: "Göteborgs Symfoniker",
      venueName: "Göteborgs Konserthus",
      city: "Göteborg",
      site: "https://www.gso.se",
      links: {
        lists: ["/program/konserter"],
        pattern: /\/program\/konserter\/[a-z0-9-]+/,
      },
      types: ["concert"],
    },
    region: "goteborg",
    examples: { events: ["/program/konserter/nyarskonserten-2027"] },
  },
  {
    venue: {
      id: "got-event",
      name: "Got Event",
      city: "Göteborg",
      site: "https://gotevent.se",
      // Ullevi, Scandinavium, Valhalla: much of it is sport.
      links: { lists: ["/"], pattern: /\/evenemang\/[a-z0-9-]+/ },
      types: ["concert"],
      skip: /frolunda|innebandy|hockey|handboll|fotboll|-mot-|-moter-|trophy|cup\b|ibk|\bhc\b|\bif\b|\bik\b/i,
    },
    region: "goteborg",
    examples: {
      events: ["/evenemang/melodifestivalen/", "/evenemang/disney-on-ice/"],
      skipped: [
        "/evenemang/frolunda-hc-shl/",
        "/evenemang/sverige-moter-oesterrike/",
        "/evenemang/invigning-gothia-innebandy-cup/",
      ],
    },
  },
  {
    venue: {
      id: "visit-kungsbacka",
      name: "Visit Kungsbacka",
      city: "Kungsbacka",
      site: "https://visitkungsbacka.se",
      // Every event page is in the (gzipped) sitemap, with its last change.
      links: {
        sitemap: "/sitemapindex.xml",
        pattern: /^\/evenemang\/importerade-evenemang\/[a-z0-9-]+$/,
      },
      // A city calendar without categories: the model reads the types.
      types: [...EVENT_TYPES],
      typesFromText: true,
    },
    region: "goteborg",
    examples: {
      events: ["/evenemang/importerade-evenemang/nyarsdagskonsert"],
    },
  },
  {
    venue: {
      id: "malmo-live",
      name: "Malmö Live",
      venueName: "Malmö Live Konserthus",
      city: "Malmö",
      site: "https://malmolive.se",
      links: { lists: ["/program"], pattern: /\/program\/[a-z0-9-]+/ },
      types: ["concert"],
    },
    region: "sverige",
    examples: { events: ["/program/nick-cave-with-colin-greenwood"] },
  },
  {
    venue: {
      id: "dalhalla",
      name: "Dalhalla",
      city: "Rättvik",
      site: "https://www.dalhalla.se",
      links: { wordpress: "konsert" },
      types: ["concert"],
      // A page per night, each with both nights in its intro and its own
      // date under "Information".
      datesAfter: "Information",
      oneEntryPerTitle: true,
    },
    region: "sverige",
    examples: { events: ["https://www.dalhalla.se/konsert/meshuggah/"] },
  },
  {
    venue: {
      id: "unity-arena",
      name: "Unity Arena",
      city: "Oslo",
      site: "https://unityarena.no",
      links: {
        lists: ["/arrangementer/"],
        pattern: /\/arrangementer\/[a-z0-9-]+/,
      },
      types: ["concert"],
    },
    region: "norden",
    examples: { events: ["/arrangementer/five-finger-death-punch/"] },
  },
  {
    venue: {
      id: "oslo-spektrum",
      name: "Oslo Spektrum",
      city: "Oslo",
      site: "https://oslospektrum.no",
      links: { wordpress: "arrangementer" },
      types: ["concert"],
      // The same events again in English.
      skip: /\/en\//,
    },
    region: "norden",
    examples: {
      events: [
        "https://oslospektrum.no/arrangementer/chance-the-rapper-coloring-book/",
      ],
      skipped: [
        "https://oslospektrum.no/en/events/kurt-nilsen-julekonsert-2027",
      ],
    },
  },
  {
    venue: {
      id: "ukk",
      name: "Uppsala Konsert & Kongress",
      city: "Uppsala",
      site: "https://ukk.se",
      // Every event is a page at the top level; so are the site's own pages.
      links: {
        lists: ["/program-och-biljetter/kalendarium/"],
        pattern: /https:\/\/ukk\.se\/[a-z0-9-]+\/(?=")/,
      },
      types: ["concert"],
      skip: /\/(program-och-biljetter|kalendarium|konferens|ditt-besok|om-ukk|kontakt|press)\/$|warhammer|pluggstuga/i,
      // A page per show: "djungelboken-the-musical-2".
      oneEntryPerTitle: true,
    },
    region: "sverige",
    examples: {
      events: ["https://ukk.se/ane-brun-i-thought-we-were-the-same-tour/"],
      skipped: ["https://ukk.se/konferens/", "https://ukk.se/kalendarium/"],
    },
  },
  {
    venue: {
      id: "vasteras-konserthus",
      name: "Västerås Konserthus",
      city: "Västerås",
      site: "https://vastmanlandsmusiken.se",
      links: {
        lists: ["/vasteras-konserthus/evenemang/"],
        pattern: /\/event\/[a-z0-9-]+\//,
      },
      types: ["concert"],
    },
    region: "sverige",
    examples: { events: ["/event/rigmor-gustafsson-kvartett/"] },
  },
  {
    venue: {
      id: "helsingborgs-konserthus",
      name: "Helsingborgs Konserthus",
      city: "Helsingborg",
      site: "https://www.helsingborgskonserthus.se",
      links: { wordpress: "event" },
      types: ["concert"],
      // No heading: the date comes after the menu and the text.
      datesWithin: 6000,
    },
    region: "sverige",
    examples: {
      events: [
        "https://www.helsingborgskonserthus.se/event/candlelight-queen-vs-abba/",
      ],
    },
  },
  {
    venue: {
      id: "royal-arena",
      name: "Royal Arena",
      city: "Köpenhamn",
      site: "https://www.royalarena.dk",
      links: { lists: ["/"], pattern: /\/all-events\/[a-z0-9-]+-ae\d+/ },
      types: ["concert"],
    },
    region: "norden",
    examples: { events: ["/all-events/lukas-graham-tickets-ae813886"] },
  },
];
