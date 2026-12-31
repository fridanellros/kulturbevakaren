# Kulturbevakaren

Mobile-friendly web app that watches for cultural events on behalf of a family: the weekly culture browsing in one place, instead of visiting every venue's site. No notifications; everything is shown in the app, with links to the venues' own pages.

## Sources

| Source                                                                                         | How it is read                                                               | Code                 |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------- |
| **Stor-Stockholm**                                                                             |                                                                              |                      |
| Visit Stockholm                                                                                | Open API (texts CC BY 4.0, Stockholm Business Region AB)                     | own code             |
| Fasching                                                                                       | WordPress API; reads only what changed (`modified_after`)                    | own code             |
| Folkoperan                                                                                     | The ticket page's list of performances, links from WordPress                 | own code             |
| Dramaten                                                                                       | Next.js page data of the repertoire and each production                      | own code             |
| Kulturhuset Stadsteatern                                                                       | Sitemap, each page's schema.org event and keywords                           | own code             |
| Liljevalchs                                                                                    | The Events Calendar's API (WordPress)                                        | Events Calendar      |
| Moderna Museet                                                                                 | WordPress API (exhibitions and program)                                      | own code             |
| Bonniers Konsthall                                                                             | The exhibitions and calendar pages                                           | own code             |
| Fotografiska                                                                                   | Each page's schema.org event, linked from two lists                          | own code             |
| Millesgården                                                                                   | Exhibition and calendar pages, read as lines of text                         | own code             |
| Kulturhuset i Ytterjärna                                                                       | The events page                                                              | own code             |
| Stockholm Live                                                                                 | WordPress for links, each page's schema.org events                           | general venue source |
| **Göteborgsregionen**                                                                          |                                                                              |                      |
| Pustervik, Göteborgs Symfoniker, Got Event                                                     | A list page for links, each page's schema.org events or written dates        | general venue source |
| Visit Kungsbacka                                                                               | Sitemap for links, written dates; the model reads the types                  | general venue source |
| Gunnebo slott och trädgårdar                                                                   | The Events Calendar's API; the model reads the types                         | Events Calendar      |
| **Sverige** (follows only)                                                                     |                                                                              |                      |
| Malmö Live, Dalhalla, Uppsala Konsert & Kongress, Västerås Konserthus, Helsingborgs Konserthus | Lists or WordPress for links, each page's schema.org events or written dates | general venue source |
| **Norden** (follows only)                                                                      |                                                                              |                      |
| Unity Arena, Oslo Spektrum, Royal Arena                                                        | Lists or WordPress for links, each page's schema.org events or written dates | general venue source |
| **Every region, by town**                                                                      |                                                                              |                      |
| United Stage (a promoter)                                                                      | WordPress for links, each tour page's schema.org events                      | own code             |

"Own code" lives in `lib/sources/<id>/`; the general venue source is `lib/sources/venue.ts` with each venue's settings in `lib/sources/venues.ts`; The Events Calendar is `lib/sources/events-calendar.ts`. Every source has saved sample responses in `__fixtures__/` and is registered in `lib/sources/registry.ts`. A source with its own code reads something the general readers cannot (an API, page data, dates written in its own way). Sources looked at and left out are in `docs/source-research.md`. Venues without API terms give facts only: title, dates, stage and a link. The job gathers what matches the search criteria (until people exist: the default profile in `lib/events/default-profile.ts`) on Mondays and Thursdays at 04:00; see `deploy/README.md`.

## Design choices

- **Only matches are stored.** The job keeps the events that match someone's search, not each venue's whole programme. Venues without API terms are copied as little as possible (facts only), and Swedish catalogue protection can cover a systematic copy of a whole programme. A changed search is caught up with by the next run, or at once when a person's settings are saved.
- **The default profile** follows Nils Landgren and likes children's theatre and ballet. It is a neutral example, in code on purpose: the job searches with it while there are no people, and the "Ny person" form starts from it in plain sight, every part of it changeable. A user's own person starts with its follows only.
- **Regular expressions, not an HTML parser.** The pages read are small and their markup is simple, and each source fails with a clear error when its page no longer looks as expected, so it is noticed and fixed. No parsing library is needed for that; one may be worth it if the sources grow more complex.
- **The fetch button starts a run in the background.** A run reads every source, some of them page by page with pauses, and writes one-liners with the language model: it takes minutes, longer than a proxy waits for an answer. The button answers at once, and the home page shows how the run went when it is read again. Only one run goes at a time.

## Development

Everything runs in the dev container (`.devcontainer/`). Inside it:

```sh
npm ci               # install the pinned packages
npm run dev          # start the dev server; open http://localhost:3000 in the laptop's browser
npm test             # run the tests once (npm run test:watch to keep watching)
npm run db:generate  # create a migration in drizzle/ after changing lib/db/schema.ts
npm run lint         # ESLint (warnings count as errors)
npm run typecheck    # TypeScript type checking
npm run format       # format all files with Prettier
npm run build        # production build
```

## Sign-in in the dev container

Sign-in uses Google through Better Auth, and only the addresses in `ALLOWED_EMAILS` may sign in. To try it locally:

1. In Google Cloud Console, create an OAuth client ID of type **Web application**, with the authorized JavaScript origin `http://localhost:3000` and the redirect URI `http://localhost:3000/api/auth/callback/google`.
2. In `.env`, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL=http://localhost:3000` and `ALLOWED_EMAILS`.
3. `npm run dev` and open http://localhost:3000. `/api/health` says `"signIn": "enabled"`, or what is missing.

To run the fetch job against the real sources from the dev container: `npm run build`, then `set -a && . ./.env && set +a && node dist/jobs/fetch-events.mjs`. Or press **Hämta evenemang nu** on the home page.

## CI

Every pull request runs `.github/workflows/ci.yml`: format check, lint, type check, tests and build. `main` is protected and only accepts changes through a pull request with green CI.

TypeScript is held at 6.x because `typescript-eslint` does not support TypeScript 7 yet.

## Database

The schema is in `lib/db/schema.ts` (Drizzle). After changing it, run `npm run db:generate -- --name <what_changed>` and commit the new SQL file in `drizzle/`; read it first.

The tests run against the dev container's Postgres, in a separate database (`<name>_test`) that the test setup creates and migrates by itself. `DATABASE_URL` must be set in `.env` (see `.env.example`).
