# Source research (2026-12-31)

A first look at the sources for Gothenburg, the big stages elsewhere in Sweden and the Nordic capitals. For each: `robots.txt`, the terms we could find (searched for scraping, automated reading, copying, data mining and copyright), and how the events are published. Each source gets a closer look in its own PR; this is where to start.

**Terms:** none of the venues' terms or about pages says anything against reading their programme. Most have only purchase terms and a privacy policy. No `robots.txt` blocks event pages. So the venue rule applies: facts only, read at most twice a week, one-liners from their text, nothing else stored.

**Not used:** spelning.se (a national concert guide, Lyrtech AB): its about page forbids copying, scraping or automated reading "i större omfattning" and use in another service without written permission (hej@spelning.se). Ticketmaster: no API key for personal use, and bot protection on the site.

## Regions

- **Home regions**, chosen per person: Stor-Stockholm (default, Södertälje and Järna included) and Göteborgsregionen. Interests and follows, every kind of event.
- **Sverige**, follows only (the "Visa även utanför" switch): Västerås, Eskilstuna, Uppsala, Linköping; Varberg, Falkenberg, Halmstad, Laholm, Båstad, Helsingborg, Lund, Malmö; Dalhalla. Big stages only.
- **Norden**, follows only: Oslo, Copenhagen, Helsinki. Big concerts only.

## What the sites publish

"Links" is where the list of events comes from, "dates" where each event's dates come from.

| Source                                            | Region    | Links                                                      | Dates                                | Notes                                                                                              |
| ------------------------------------------------- | --------- | ---------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| KMH, `kmh.se`                                     | Stockholm | to find                                                    | to find                              | No event links on the front page.                                                                  |
| Orionteatern, `orionteatern.se`                   | Stockholm | sitemap (`/scen/…`, `/scenkonst/…`)                        | to find                              |                                                                                                    |
| Konserthuset, `konserthuset.se`                   | Stockholm | to find                                                    | to find                              | No sitemap; drawn by JavaScript?                                                                   |
| Cirkus, `cirkus.se`                               | Stockholm | —                                                          | —                                    | Answered 429 (too many requests) to the first request: bot protection? Try once more, slowly.      |
| Göta Lejon, `gotalejon.se`                        | Stockholm | to find                                                    | to find                              | Next.js, no sitemap.                                                                               |
| Stockholm Live, `stockholmlive.com`               | Stockholm | WordPress type `events` (284)                              | each page's embedded `startDate`     | Avicii Arena, Strawberry Arena, Tele2 Arena, Hovet, Annexet. Tickets: AXS, Tickster, Ticketmaster. |
| goteborg.com                                      | Göteborg  | to find (no WordPress API)                                 | page text ("1 januari 2027 19:30")   | The city's calendar, like Visit Stockholm: ask Göteborg & Co about open data?                      |
| GöteborgsOperan, `opera.se`                       | Göteborg  | calendar page                                              | to find                              | Next.js. Tickets: Ticketco, Nortic.                                                                |
| Göteborgs Symfoniker, `gso.se`                    | Göteborg  | programme page                                             | page text ("5 jan 15.00")            | WordPress without an events type.                                                                  |
| Pustervik, `pustervik.nu`                         | Göteborg  | to find                                                    | schema.org `Event`                   | Tickster.                                                                                          |
| Liseberg, `liseberg.se`                           | Göteborg  | sitemap (`/underhallning/…`)                               | to find                              | Next.js.                                                                                           |
| Got Event, `gotevent.se`                          | Göteborg  | event pages (`/evenemang/…`)                               | page text ("3 januari, 2027, 19:30") | Ullevi, Scandinavium. Ticketmaster.                                                                |
| Dalhalla, `dalhalla.se`                           | Sverige   | WordPress type `konsert` (26)                              | page text ("17 juli 2027 20:00")     | Tickster.                                                                                          |
| Malmö Live, `malmolive.se`                        | Sverige   | programme pages                                            | schema.org `Event`                   |                                                                                                    |
| Malmö Arena, `malmoarena.com`                     | Sverige   | to find                                                    | to find                              | Event pages lead to Ticketmaster.                                                                  |
| Sofiero, `sofiero.se`                             | Sverige   | WordPress type `event` (4)                                 | schema.org `Event` on `nojet.se`     | Summer concerts sold by Nöjet, whose pages carry schema.org.                                       |
| Uppsala Konsert & Kongress, `ukk.se`              | Sverige   | to find                                                    | to find                              | WordPress without an events type.                                                                  |
| Västerås Konserthus, `vastmanlandsmusiken.se`     | Sverige   | WordPress type `event` (1,156, all of Västmanlandsmusiken) | to find                              | Filter to the concert hall.                                                                        |
| Linköping Konsert & Kongress, `visitlinkoping.se` | Sverige   | event pages                                                | page text ("6 Feb")                  | Visit Linköping's calendar also covers Saab Arena?                                                 |
| Helsingborg Arena, Halmstad Arena                 | Sverige   | to find                                                    | to find                              |                                                                                                    |
| Saab Arena (Linköping), Eskilstuna's arena        | Sverige   | —                                                          | —                                    | Domain not found yet.                                                                              |
| Varberg, Falkenberg, Laholm, Båstad, Lund         | Sverige   | —                                                          | —                                    | Not looked at yet: only their big summer stages, if any.                                           |
| Oslo Spektrum, `oslospektrum.no`                  | Norden    | WordPress type `arrangementer` (89), sitemap               | to find                              | `robots.txt` signals `ai-train=no` (like Moderna Museet). Tickets: Ticketmaster.                   |
| Unity Arena, `unityarena.no`                      | Norden    | event pages (`/arrangementer/…`)                           | page text ("28. april 2027")         | Ticketmaster, Live Nation.                                                                         |
| Royal Arena, `royalarena.dk`                      | Norden    | to find                                                    | to find                              | Next.js, no sitemap.                                                                               |
| Helsinki Halli                                    | Norden    | —                                                          | —                                    | Domain not found yet.                                                                              |

No site puts the dates in its WordPress API, so the dates always come from the pages.

## Design for many sources

- **Each source says its region** in the registry (`stockholm`, `goteborg`, `sverige`, `norden`). Sources outside the home regions are read only when someone has "Visa även utanför" on, and only for follows.
- **A general venue source**, built from settings instead of code: where the links come from (a WordPress type, a list page and a link pattern, or the sitemap) and how a page is read (schema.org with `lib/sources/schema-org.ts`, or a date in the page's text). A new venue is then a few lines, a saved sample and a test. Only odd sites get their own reader.
- **Shared date reading:** the Swedish dates written in pages ("17 juli 2027 20:00", "3 januari, 2027, 19:30", "5 jan 15.00"; Norwegian "28. april 2027") move into one tested module, used by Millesgården, Bonniers Konsthall and the new sources.
- **Read a page only when it has changed**, with the page cache (`source_pages`) that Kulturhuset Stadsteatern uses, by the sitemap's `lastmod` or WordPress's `modified`. With 30–40 sources this keeps a run's requests low.
- **Sources in parallel**, a few at a time (each still one request at a time per site, with its pause), so a run stays a few minutes.

## On the screens

- **Links lead to the event's information, not to a ticket shop.** Each event has a page link (the venue's own page about it) and, when known, a ticket link. The card's title opens the page; a small "Biljetter" link sits beside it. A ticket seller (Ticketmaster, AXS, Eventim, Tickster, Nortic, Ticketco …) is never the page link: the arenas' sources take their own event page (Got Event, Unity Arena, Oslo Spektrum's front page links straight to Ticketmaster), and Visit Stockholm, whose `external_website_url` is sometimes Ticketmaster, links its own page (`visitstockholm.com/events/<url>/next/`, in English) when the organiser's link is a ticket seller. A new nullable column `events.ticket_url` holds the ticket link.

- **The fetch, as progress:** while a run goes, the home page shows a bar ("Hämtar … 12 av 34 källor") that moves as each source finishes, instead of the list of every source. When it is done: the counts, and only the sources that failed. The full list stays one tap away. The run records each source as it finishes, and the page reads it again every few seconds while a run goes.
- **Sources per account, not per person:** a gear on the fetch panel opens the sources, grouped by region, all on from the start. The job reads a source if anyone has it on; each person sees matches from the sources their account has on.
- **"Nya":** a third tab on a person's events, next to Alla and Sparade: what has arrived since the last visit. The number on the home card leads to it.
