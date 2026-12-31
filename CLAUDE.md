# Kulturbevakaren

## Pick up here (updated 2026-12-31)

Update or remove this section when the items are done.

**Deployed** (2026-12-31): #85 runs on the server over HTTPS (the owner's nginx, Let's Encrypt), released by hand as in `deploy/README.md` (Update); health ok, 25 sources. The hostname is never written in checked-in files.

**For you:**

1. Merge #89 (one card for a night two sources list), then release: #86 United Stage, #88 Dalhalla's dates and #89 together, so United Stage's duplicates never show. No migrations, no setting changes. After the release Dalhalla's events are replaced once (new ids, one card per artist): they show under "Nya" again, and a star on one must be set again.
2. Check after the release: Winnerbäck at Dalhalla is one card with 14 and 15 July (with "Visa även utanför" on); Göteborg 2 July (Trädgårdsföreningen) shows in Göteborgsregionen.
3. Existing follows get their other spellings at each person's next save (#82).
4. Tickster: a key was requested on 2026-12-30; it would also bring Orionteatern.
5. Feeds to ask for, if wanted: KMH (Confetti's terms), Konserthuset, Operan, Göteborg & Co (goteborg.com, too heavy to read).

**Next, start here** (no need to ask between PRs): the promoters, as United Stage (`lib/sources/united-stage/`, `regionOfCity`, `promoter: true` in the registry):

- **All Things Live** (`allthingslive.se`, Next.js; Blixten & Co's domains no longer answer, All Things Live seems to have taken its place): check its terms first (`/integritet` had nothing against reading; look for other terms). `sitemap.xml` lists 118 `/event/…` pages with `lastmod`; each page's `__NEXT_DATA__` has `events[]` with `name`, `date`, `startTime`, `venue.name`, `venue.city`, `type` ("Konsert") and `ticket`. `robots.txt` blocks only `/components`.
- **FKP Scorpio** (`fkpscorpio.se`, TYPO3): `/evenemang/` lists artists over about ten pages (`tx_corporate_eventlist[page]=N` links with a `cHash`, follow them as linked); each `/evenemang/detail/<artist>/` has a schema.org `MusicGroup` with `event[]` (`MusicEvent`: `startDate`, `location.name`, `location.address` "Göteborg, Sverige" as text, `offers.url`). The sitemap has no event pages. `robots.txt` allows; no terms found against reading.
- Then Cirkus (answered 429 once), Göta Lejon, Liseberg, Gröna Lund; GöteborgsOperan once its types can be read; Linköping; summer stages on the west coast; Helsinki; the gardens again in spring (`docs/source-research.md`, Not added yet).

**Next, with the user** (a larger change: plan first):

- **Newsletters as a source**, the user's idea: a mailbox only the app reads (for example a new Gmail account with an app password, read over IMAP in each job run, its login a feature setting in `deploy/.env`), subscribed to the general "new concerts" newsletters of Ticketmaster and Live Nation. Facts only (artist, date, city, venue, link), the region from the city (`regionOfCity`), matched against everyone's follows. Fragile HTML: the source fails clearly when a newsletter gives no events. The user sets up the mailbox.
- Suggestions to remove an interest that has stopped matching (needs a history of matches).
- Then Tickster once there is a key, step 15, or the open questions.

**Decided 2026-12-31:**

- A garden type ("Trädgård") and garden sources, though not culture (option b).
- Follows get other spellings from the model, shown and removable; names in an event's text count for follows.
- Suggestions are open, never a hidden profile: asked for by a button, built from the free text, follows and stars, half deliberately "Något nytt".
- The older sources keep their own code where they read something the general readers cannot; Fotografiska and Kulturhuset Stadsteatern stay too (different event ids, keywords as description).
- Sources are chosen per account, not per person: a gear on the fetch panel, all on from the start (was open question 2).
- Home regions Stor-Stockholm and Göteborgsregionen; elsewhere in Sverige and in the Nordic capitals only follows, and only big stages (`docs/source-research.md`).
- An event links to its information page; a ticket seller is only ever the ticket link.
- A "Nya" tab on a person's events; the fetch shown as progress.

**Decided 2026-12-30:**

- Ticketmaster gives Discovery API keys only to company email addresses, so there is no key. Its site is not read either: it refused the API for personal use, its pages have bot protection (captcha, 403), and its terms elsewhere forbid automated access. Newsletters (above) are the way instead.
- Age limits: an interest match is hidden for someone too young; a follow match is shown with the limit written out ("från 18 år").
- Types are not set by hand; the free text says which types the person does not want.
- Moderna Museet gets one-liners despite `ai-train=no` (nothing is trained, only the one-liner is stored).
- Follows may match outside the region, behind a switch per person (off by default); interests stay inside the region.

**Sources now:** Visit Stockholm, Fasching, Folkoperan, Dramaten, Liljevalchs, Moderna Museet, Bonniers Konsthall, Fotografiska, Millesgården, Kulturhuset i Ytterjärna, Kulturhuset Stadsteatern, Gunnebo (Göteborg; gardens), the promoter United Stage (every region, by town), and by the general venue source (`lib/sources/venues.ts`) Stockholm Live; Pustervik, Göteborgs Symfoniker, Got Event and Visit Kungsbacka (Göteborg); Malmö Live, Dalhalla, Uppsala Konsert & Kongress, Västerås Konserthus and Helsingborgs Konserthus (Sverige); Unity Arena, Oslo Spektrum and Royal Arena (Norden), all facts only, except Visit Stockholm's CC BY texts. Tickster waits for a key (Orionteatern comes with it), Operan and Konserthuset for a feed; Ticketmaster has no key (see Decided).

"Facts only" means title, dates, stage and a link to the venue's page: no descriptions or images. A source may put plain facts such as its categories ("Barn & unga") in the description, so interests can match them. Each matched event also gets a one-liner in our own words, written by the language model from the venue's text, so the user can decide whether to read more on the venue's page. A source passes that text as `sourceText` (Visit Stockholm: its description, which is also stored); without it no one-liner is asked for; it is never stored or logged, only the one-liner and a hash of the text (`events.one_liner_of`, so a changed text gets a new one-liner). At most 200 a run, four at a time; a failure is retried in a later run that reads the event. Visit Stockholm's one-liners are adapted CC BY texts, so their cards credit Stockholm Business Region AB, link the licence and say "sammanfattad". Sample responses in the repo carry made-up texts ("Exempeltext …"), never the venues' own. The user does not ask the venues for permission: two fetches a week is no more than their own browsing.

**Context for Claude:**

- Step 14 (language model, #35 and after): the user chose **Claude Haiku 5.5** (`claude-haiku-5-5`, `lib/llm/`) over Gemini 3.5 Flash-Lite. `ANTHROPIC_API_KEY` is a feature setting: without it the free text is read by its commas and no one-liners are written. `npm run try:model` tries the instructions on real data. The user allows passing the facts-only venues' texts to the model for the one-liner, as long as only the one-liner is stored.

- Step 8 is done (#13–#15, #20). Step 9: search criteria (#21), default profile with interests and removal of unmatched events (#22), Fasching (#23), reading only what is new (#24), Folkoperan (#25), Dramaten (#26). Step 11: sign-in with Better Auth; the fetch button's Server Action refuses without a signed-in user. Step 12: people (#28), per-person matches and the events screen (#29), free text read as comma-separated interests (#30), watch settings (12c).
- Words that only name a type (film, bio, teater …) are dropped from the model's interests, so the interest covers the whole type; the model gives an age only when the text states it. Hand-written interests match words, so they can be wrong: "familj" also matches Dramaten's _Familjen Bra_, which is probably not for children. Step 14's language model is meant to fix that.
- A whole job run (four sources) takes about 15 seconds; Dramaten is most of it (one page per production, with a half-second pause between them).
- The default profile (`lib/events/default-profile.ts`, used by `defaultProfile` in `criteria.ts`: follows Nils Landgren, who plays Fasching every year; interests barnteater and balett, written as types plus words) is a neutral example, deliberately in code: the job uses it while there are no people, and the "Ny person" form starts from it in plain sight (`PERSON_TEMPLATE`: its follows as chips, its interests as free text), all of which can be changed.
- Every user has their own person ("Du", `people.is_self`, at most one per user by a unique index): `ensureSelf` creates it with the template's follows but no free text (the template's barnteater read the user as a child) and the Google first name when the home page is first opened. It is listed first and cannot be deleted (it would only come back).
- The free text is read by `readFreeText` (`lib/people/free-text.ts`) when a person is saved: by Claude when `ANTHROPIC_API_KEY` is set (15 s, no retry), otherwise or on failure by its commas (each phrase an interest of any type); empty text gives no interests (then only follows match). The reading (`people.reading`: by, avoid, age, when) is kept while the text is unchanged and was read by the model. Avoids stop interest matches for that person, not follows, and are not part of the combined search; age and when are shown only. Age limits: the one-liner request also reads the lowest age from the venue's text (`events.min_age`); a person with a birth year (`people.birth_year`, optional) who is too young in the event's year (or the first day searched, if it is already running) gets no interest match, and a follow match marked "(från N år)". Changing what the task asks changes `TASK_VERSION` in `one-liners.ts`, so every event is asked once more. Types are not set by hand (since 2026-12-30): the model gives each interest its types and puts a type the text says no to in `reading.skipTypes` ("ingen opera"), which is left out of the interests; `people.types` is kept in the database but no longer used. Follows match whatever the type; a gift date moves the start. The job searches once with everyone's criteria together (`criteriaForEveryone`) and updates `person_events` after each run; a saved match stays until its event ends.
- Regions: every event has a `region` (`events.region`); a local source's registry entry says its region (`stockholm`) and the job puts its events there, while a national source gives each event its own (`sverige`, `norden`). Each person has a home region (`people.region`, chosen as "Område" in both forms: Stor-Stockholm, the default, or Göteborgsregionen; `lib/regions.ts`) and `follows_elsewhere`, the settings switch "Visa även utanför <region>": outside the region only follows match, and only with the switch on; they are shown in their own group with the city. The everyone search has no region, so the sources get everything. An event whose region is not known counts as inside.
- Follows match as whole names in the title (a genitive s allowed), without accents, case, hyphens or extra spaces (`nameText` in `criteria.ts`), and also by other spellings: when a person is saved the model gives them for each new follow (`aliasesTask`, `lib/people/aliases.ts`; "Jocke Berg" for "Joakim Berg", Tchaikovsky for Tjajkovskij; never another artist or a bare first name or surname), stored in `people.follow_aliases` and shown under the chip ("matchar också"), where a person can remove one but not add one. A name is asked once; without the model it gets none until a later save. Follows also match the names the one-liner request reads from the venue's text (performers, composers through their works, conductors, directors; `events.names`, facts only), and while fetching the venue's text itself, so such an event is kept until its names are read.
- Duplicates across sources (decided 2026-12-31): a night that two sources list (a venue and the promoter United Stage) is one card, merged only when shown (`groupDuplicates`, `lib/events/duplicates.ts`): the same city, a shared day, and a followed name in common, or for interest matches the same title. The venue's own listing gives the card (a source marked `promoter` in the registry comes second); the ticket link and one-liner come from either; the star saves every listing; it is new only when every listing is, and the home page counts it once (`countNew`). Every source keeps its own event in the database.
- Suggestions ("Förslag" on the settings screen, decided 2026-12-31): never a hidden recommender profile. Asked for only when the button is pressed (`suggestFor`, `lib/people/suggestions.ts`, `suggestionsTask`), built only from the free text, the follows, the starred events and a handful of nearby events that match nothing of the person's (a different handful each day). At most three "Mer av det du gillar" (each with a starred event behind it) and two "Något nytt" (deliberately different, so suggestions do not narrow). Each says what it is built on; accepting puts it in the form as a change to save; one turned down is kept in `people.dismissed_suggestions` and not offered again. Unstarred matches never count against anything. Nothing is stored about the suggestions themselves.
- Forms with Server Actions: React resets a form after its `action`, which puts controlled checkboxes back to their HTML defaults. The settings form is submitted by hand (`onSubmit` + `startTransition`) for that reason.
- Vitest cannot render `async` Server Components, so `app/page.tsx` stays thin (reads data, renders `app/home.tsx`) and the tests render the synchronous view.
- Ruleset "Protect main": PR required, checks `ci` and `image` must pass, branches need not be up to date, no force push or deletion.
- `gh pr edit` fails on a GitHub CLI bug (Projects classic). Change a PR's title or body with `gh api -X PATCH repos/{owner}/{repo}/pulls/<n> -f title=… -f body=…`.
- The dev container has no Docker and no Python. Script with Node or shell. The image is built and smoke-tested only in CI (the `image` job, on arm64, next to a throwaway Postgres).
- No test may call Claude: `vitest.setup.ts` removes `ANTHROPIC_API_KEY` from the tests' environment, and `test/fake-model.ts` stands in for the model.
- Tests need the dev container's Postgres and `DATABASE_URL` in `.env`; the test database `<name>_test` is created and migrated automatically.
- TypeScript is held at 6.0.x because `typescript-eslint` does not support 7; Dependabot ignores it. Dependabot also ignores Postgres major versions (upgrade deliberately, including the service image in `.github/workflows/ci.yml`).
- esbuild's install script is denied in `package.json` (`allowScripts`); it is not needed. `npm audit` shows 4 moderate findings in an old esbuild inside `drizzle-kit`, a dev-only tool; left for Dependabot.
- Job scripts in `jobs/` are bundled by esbuild to ESM with a `createRequire` banner (for `pg`) and run in the image as `node dist/jobs/*.mjs`.
- Server secrets and the sign-in allow-list (`ALLOWED_EMAILS`, two test users) are only in `deploy/.env`. Never put those addresses in code, tests, commits or PRs.

## About the project

Mobile-friendly web app that watches for cultural events on behalf of a family. The user signs in with Google, adds people (themselves and others) and sees events that suit each of them.

The point: gather the weekly culture browsing in one place, instead of visiting every venue's site, searching and watching for releases by hand. No newsletters, no spam, no notifications: everything is shown in the app, and each event links to the venue's own page.

The project has two purposes: a useful product, and learning modern AI-assisted development in a professional way. Work as in an enterprise project, but keep the solutions reasonably small.

## About the user

Experienced developer (web and embedded) who has not coded for 8 years. New to modern frontend.

- Reply in English.
- Take one step at a time. Say what we are doing and why before doing it.
- Briefly explain new tools and concepts the first time they come up.

## Decided

- No notifications (no push, no email): everything is shown in the app only.
- Public GitHub repo.
- All development happens in a dev container. Installing Node on the laptop is not a requirement.
- Test-driven development.
- CI/CD with GitHub Actions.
- Hosted on a local server that is not ours, with our own domain. Releases are by hand (scp), never automatic.
- Google sign-in. Everyone who is allowed to sign in can create their own people.

## Stack

- Next.js + TypeScript, as a PWA
- Postgres in its own container
- Google sign-in through an existing library, with a list of allowed email addresses
- Docker Compose on the server, served over HTTPS by the server's existing nginx reverse proxy, set up by the server's owner
- Vitest for logic, integration tests against a real Postgres, Playwright for complete flows
- A job twice a week (Monday and Thursday at 04:00) that gathers events by search criteria, stores the matches and removes ended ones; a button starts it at any time
- Artists are matched with ordinary search, free text with a language model via API (paid separately)

Formatting: Prettier. Linting: ESLint with `eslint-config-next` (step 5). ORM: Drizzle with the `pg` driver, migrations in `drizzle/` (step 8).

Sign-in: Better Auth (`lib/auth/`), Google only, users and sessions in our Postgres (tables `users`, `sessions`, `accounts`, `verifications`). The allow-list is checked when a user or session is created and on every session check (`getSignedInUser`, the data access layer); call it in pages and Server Actions, not in layouts. Not chosen yet: how the server is reached from outside. Suggest and briefly justify when the choice is needed.

## Development environment

- Laptop: HP EliteBook 8470w, 8 GB RAM, Ubuntu 26.04. Keep the containers lean on memory.
- `.devcontainer/` describes the environment: one container for the app and tools, one for Postgres.
- Claude Code is first started on the laptop to create the dev container. After that it runs inside the container.
- Pin the versions of Node, Postgres and packages.

## Server

- Raspberry Pi, arm64 (aarch64), Raspberry Pi OS. Docker and Docker Compose installed; container stacks are run by systemd.
- The app listens on port 8082; the owner's nginx serves it over HTTPS with our own domain.
- The server is not ours. Nothing on it changes by itself: a release is copied to it by hand (`deploy/README.md`), and its owner decides about everything outside our folder, HTTPS included.
- An nginx reverse proxy already runs on the server. HTTPS is set up there, not in the app's own stack. The app must then work behind a proxy (forwarded host and protocol headers).
- Images must be built for `linux/arm64`.

## Way of working

- Show a plan and wait for approval before larger changes.
- Write a failing test, show that it fails, write the least code that makes it pass, then clean up.
- Do not change a test just to make it pass.
- One small feature per branch and pull request. Do not push directly to `main` after the initial setup.
- Run formatting, type checking and tests before saying that something is done. Show the result.
- Database migrations only add tables and columns, so an older image can still run against a newer database (rollback). Remove things in a later migration, once no deployed version uses them.
- Next.js 16 may differ from what Claude learned: APIs, conventions and file structure change between versions. Read the relevant guide in `node_modules/next/dist/docs/` before writing Next code, and heed deprecation notices. (Next's own `AGENTS.md` is switched off in `next.config.ts`; agent instructions live here.)

## CI/CD

- **CI:** every pull request runs formatting, linting, type checking, tests and build. `main` is protected and requires green CI.
- **Gemini reviews**, started by hand (Actions → Run workflow), never on pull requests (the per-PR review was removed on 2026-12-31 to save credits): `gemini-codebase-review` reviews the whole codebase against `CLAUDE.md` and the editable `.github/gemini/review-instructions.md`, and opens an issue with its findings. Two outsider reviews, `gemini-outsider-review` (with `README.md` and `deploy/README.md`) and `gemini-outsider-review-blind` (no Markdown): Gemini as a developer new to the project, deliberately not given `CLAUDE.md`, the review instructions or the review machinery, with its own instructions in `.github/gemini/outsider-instructions.md`; keep them free of our decisions. All send one streamed request with no tools (`.github/scripts/`, Gemini credits are prepaid). Their comments are opinions: go through each with the user, say whether you agree and why, and let the user decide. Key: the `GEMINI_API_KEY` repository secret.
- **CD:** after a merge to `main`, a container image is built and pushed to GitHub Container Registry (public image). The server is updated by hand, as described in `deploy/README.md`: the changed files are copied with scp, the new image is pulled, and the health check is read. A rollback picks an earlier image tag. There are no automatic updates: the server is not ours (step 13 dropped).
- Do not use a self-hosted GitHub runner on the home server. The repo is public, so an outsider's pull request could then run code inside the home network.

## Configuration and graceful degradation

- All settings are read and checked in `lib/config.ts`. Every key must be in `.env.example` and `deploy/.env.example` (a test checks it). Server secrets live in `deploy/.env`, which is copied to the server and never committed.
- Required settings (database): the app refuses to start and names what is missing. Feature settings (a source's key): only that feature is switched off and `/api/health` says why. Security settings (sign-in): fail closed.
- What a source is lives in code (`lib/sources/registry.ts`); its keys and the `DISABLED_SOURCES` kill switch live in the environment; which sources an account has switched off lives in the database (`switched_off_sources`, "Källor" behind the gear on the fetch panel; all on from the start). Matches are stored for every source and only filtered when shown; the job skips a source that every account has switched off.
- Sources that can read only what is new (`readsChangesSince` in the registry) get `since`: the start of their last successful run with the same search (`criteriaFingerprint`, which ignores the from date). A full read happens when the search changed or the last full read is six days old; only full reads remove events that are gone.
- Each source runs on its own: one failing source does not stop the others. Temporary errors get one retry; every request has a timeout.
- A PR that adds or changes a setting says so in its description, so the server's `.env` can be updated before the release.

## Security in a public repo

- Secrets live in `.env` locally and in GitHub Secrets for CI. Never in git. Keep `.env.example` up to date.
- If a secret ends up in a commit it must be rotated, not just deleted.
- No real names, ages or interests from the family in code, tests or examples.
- Do not write out the home address, IP addresses or details about the home network.

## Concepts

Swedish terms from the mockup in parentheses.

- **Person** (Person): someone you watch for events on behalf of.
- **Follows** (Följer): specific artists, groups or people, e.g. Cirkus Cirkör. Exact matches.
- **Interests** (Intressen): free text that is interpreted into a profile (what, age, when, avoids). The interpretation is shown to the user.
- **Types** (Typer): theatre, circus, musical, opera, dance, concert, exhibition, film, stand-up, and garden (Trädgård: not culture but near it, chosen 2026-12-31 for "odling och trädgård").
- **Places** (Platser): areas (Greater Stockholm, Gothenburg) and individual venues (Dramaten).
- **Sources** (Källor): services and websites that events are fetched from.
- **Gift mode** (Presentläge): the date the gift is given. Only events after it are shown.

## Screens

Clickable mockup: https://claude.ai/artifact/DgkT4buAsmtkseWPzinEuX (private, requires sign-in)

1. Home: one card per person with the number of new events and a gear icon
2. Events for the person: "Följer" (Follows) and "Passar intressen" (Matches interests), with an explanation for each match. A star saves the event.
3. Watch settings (Bevakning): Follows, Interests, Types, Places, Sources
4. New person: name, gift mode, free text

## Data sources

- Visit Stockholm: open API, texts under CC BY 4.0. https://api.visitstockholm.com/documentation/ Start here.
  - Events: `/api/public-v1/events/`, no key, 16 per page, `?page=N`. Filter with `?subcategory=theatre` or `?categories=music`; an unknown parameter is silently ignored and returns everything.
  - Each event lists every subcategory of its category, so the type comes from the query that found it. There is no circus category.
  - Attribution: credit Stockholm Business Region AB, link the licence and say if texts were changed.
  - `external_website_url` is the organiser's link, sometimes a ticket shop (Ticketmaster). A ticket shop's link becomes the event's ticket link (`events.ticket_url`, `lib/sources/tickets.ts`), and the event links to Visit Stockholm's own page, `https://www.visitstockholm.com/events/<url>/next/` (in English), instead.
- Fasching (jazz club): WordPress API `https://www.fasching.se/wp-json/wp/v2/posts`, newest first, `?lang=sv`. Concert facts are in `meta`: `dates[].date_time` (several per post possible), `dates[].stage_post`, `duration`, `buy_link` (Nortic). No API terms; `robots.txt` only blocks `/wp-admin/`. All concerts → type concert.
- Kulturhuset Stadsteatern (source `kulturhuset-stadsteatern`): no API. `sitemap.xml` (one file, about 700 pages, each with `lastmod`) lists the event pages (`/teater/…`, `/barn-ung/…`, `/konserter/…`, `/bio/…`, `/utstallningar/…`, `/cirkus/…`, `/dans/…`, `/standup/…`, about 300); each has a schema.org `Event` in JSON-LD with `startDate`, `endDate` (with offset), `location.name` and `keywords` ("Cirkus, Sergels torg, Lilla scenen, plan E, kulturhuset stadsteatern, <title>"), which become the description. The kind comes from the path (`barn-ung` → theatre); tours and series have no dates and are skipped. The source reads at most 50 pages a run, newest `lastmod` first, 0.5 s apart, and keeps what it read in `source_pages` (facts only, `lib/sources/page-cache.ts`): a page is read again only when its `lastmod` changes, so the first full read takes about six runs. The description goes to the one-liner only when a page is read. `robots.txt` does not block event pages. Tickets through their own `tix.` system.
- Ticketmaster Discovery API: https://developer.ticketmaster.com. Free key, 5,000 calls a day; 2 or 5 requests a second (their pages disagree, plan for 2). Sweden is supported: `countryCode=SE`, market 500. Search by `keyword`, `classificationName`, `city`, date range; only the first 1,000 results of a search can be paged. Terms: store "only for reasonable periods" to provide the service, remove content within 24 hours on request, no replicating Ticketmaster. The International Discovery API is being merged into the Discovery API. **No key for us**: keys go only to company email addresses (2026-12-30), and the site is not read (bot protection; its terms elsewhere forbid automated access). Its and Live Nation's newsletters are the planned way instead.
- Tickster: events API 1.0 (`https://event.api.tickster.com`, key in header `x-api-key`): all upcoming events in pages of up to 100, a free-text `query`, no city or category filter (filter on `venue.city`). Also a daily file of all upcoming events. Key process and terms unknown: `developer.tickster.com/register` refuses automated clients; the user asked Tickster for a key on 2026-12-30. Does not cover the venues above, which use other ticket systems.
- Dramaten (source `dramaten`): no API. `/repertoar` lists the productions and each production page has its performances, both as Next.js page data (`__NEXT_DATA__`, `pageProps.content`). A read is 1 + about 24 requests, one at a time with a 0.5 s pause. Links in the list end with `/`, which redirects; the source drops it. Guided tours (category `guidningar`) and school performances (`skolföreställning`) are skipped. Categories become the description. Fragile if they redesign; the source then fails clearly ("no page data").
- Folkoperan (source `folkoperan`): WordPress, but the API has no dates. `https://folkoperan.se/kop-biljetter/` lists every upcoming performance (rows `li.c-event-list__item`: title, Swedish date, time; some rows appear twice); "PREMIÄR" is removed from titles. Links come from `wp-json/wp/v2/fo_production` (productions, preferred) and `fo_production_show` (single shows). Foajé shows are concerts, the rest opera. Tickets through `biljetter.folkoperan.se`. `robots.txt` only blocks the admin pages.
- Liljevalchs (source `liljevalchs`): WordPress with The Events Calendar, whose API `/wp-json/tribe/events/v1/events` gives start and end in Stockholm time, categories and venue. `start_date` filters on the start, so the source asks from two years back with `ends_after` = the from date. Swedish entries only (English ones are under `/en/`); the same title becomes one entry with each timed start; "Fri entré …" is skipped. Everything is type exhibition (exhibitions, workshops, guided tours); categories become the description.
- Moderna Museet (source `moderna-museet`): WordPress API, types `exhibition` (dates in `acf.dates`, YYYYMMDD) and `event` (the program; dates only as text in `date_range`: "26.1 2027", "21.2–9.5 2027", "18.11 2026–24.1 2027"; filters in `moderna_calendar_filter`). Every page exists in Swedish and English, for Stockholm and Malmö: only `/sv/stockholm/` is kept. Exhibitions without dates (pages within one) are skipped, and so is a program item with an exhibition's title (its guided tours) or one that is free admission ("Fri fredag"). Program items filtered "Film" are films, the rest exhibitions; filter names become the description. Its `robots.txt` signals `ai-train=no`: the user accepted the one-liner from its texts (2026-12-30), as nothing is trained and only the one-liner is stored.
- Bonniers Konsthall (source `bonniers-konsthall`): WordPress, but its API has no dates (and `bonnier_exhibition` answers with a PHP warning before the JSON). The source reads the lists people see: `/utstallningar/` (current and coming; "09 dec" → "14 feb 2027", the start's year from the end) and `/kalender/` (12 a page, `?query-0-page=N` while the page links to the next; "tor 07 jan" without a year, found by the weekday near today). The calendar category is in each item's class (`calendar_event_category-barn-och-familj`) and becomes the description. Everything is type exhibition; the same title on several days is one entry. No text for a one-liner. Fragile if they redesign; the source then fails clearly.
- Fotografiska (source `fotografiska`): the Stockholm site is `stockholm.fotografiska.com` (Next.js and Sanity; `www.fotografiska.com` is the global site). No open API, but each page under `/sv/exhibitions/` and `/sv/events/` has a schema.org `ExhibitionEvent` or `Event` in JSON-LD, dates as midnight UTC. The source reads `/sv/utstallningar` and `/sv/events` for links, then each page (about 16 requests, 0.5 s apart), with the general reader `lib/sources/schema-org.ts` (for Kulturhuset later too). Everything is type exhibition; the JSON-LD description goes only to the one-liner. `robots.txt` allows everything.
- Millesgården (source `millesgarden`, city Lidingö): no API; pages written as text in the museum's own CMS. The source reads three pages as lines of text: `/utstallningar/aktuella-utstallningar-pa-millesgarden` and `/utstallningar/kommande-utstallningar` (a title, then "12 september 2026 - 29 mars 2027" or "16 nov 2027 – 16 jan 2028"; a title in capitals may have its name on the line below) and `/besoka-museet/kalendarium-och-evenemang` (month headings, "Tisdag 8 december kl 13:00", then a title). The same calendar title is one entry with each time. Everything is type exhibition; an exhibition's first line of text goes to the one-liner. `robots.txt` blocks only `/mb/*`. The most fragile source: it fails clearly when no current exhibition is found.
- Kulturhuset i Ytterjärna (source `kulturhuset-ytterjarna`, city Järna): its own site is `kulturhuset.nu` (`ytterjarnakulturhus.se` is a parked domain). WordPress, but its events are not in the API. `/evenemang/` lists every upcoming event, one page: an `<article class="… type-event … event-category-musik">` with a title link and "torsdag 7/1 2027 kl 12:12". Categories give the types (musik, sång, 12:12 → concert; nycirkus → circus; dans, eurytmi → dance; otherwise concert) and their names the description. The same title (the monthly 12:12 lunch concerts) is one entry with each time. No text for a one-liner. `robots.txt` allows everything.
- Gunnebo (source `gunnebo`, city Mölndal, region Göteborg): The Events Calendar like Liljevalchs, read by the shared `lib/sources/events-calendar.ts` (Liljevalchs is its settings too). Guided tours, garden events, courses and concerts without reliable categories, so `typesFromText` (garden, exhibition, concert, theatre as the guess).
- United Stage (source `united-stage`, a promoter: Winnerbäck's tours and many arena, festival and summer-stage concerts across the Nordics): WordPress type `event` lists a page per tour (`modified` for the page cache, at most 40 changed pages a run); each page has a schema.org event per date with venue, town (`addressLocality`, in capitals; `addressCountry` is always SE, even for Oslo) and ticket link. One entry per venue of a tour, in the region of its town (`regionOfCity` in `lib/regions.ts`: the home regions' municipalities, known Nordic cities and any town with ø or æ as Norden, the rest Sverige); the same date at the same venue on a presale page counts once. Types from the title (comedy → stand-up, musical); facts only. No terms against reading.
- Live Nation and Luger (Live Nation's): not used. Live Nation's terms forbid copying or spreading any part of the site without written consent; Luger uses Live Nation's policies.
- KMH (Kungliga Musikhögskolan): not used. Its calendar is an embed from Confetti (`kmh.confetti.events`), whose attendee terms say "We do not allow automatic reading of the Service". Ask KMH for a feed (Confetti has an API for organisers).
- Orionteatern: its pages give only the premiere ("Premiär 2027-02-13"); tickets through Tickster, so it comes with the Tickster key.
- Konserthuset (Stockholm): no sitemap; the calendar shows the next 10 events and loads the rest through undocumented POST endpoints (`/CalendarSlideBlock/…`). Ask for a feed, as with Operan.
- GöteborgsOperan (`opera.se`): readable by the venue source (`/forestallningar/sasong-…/`, dates within 3,000 characters, Wicked with 41 performances), but a page does not say whether it is opera, ballet or musical; wait until the type can be read.
- Sofiero: four summer concerts (WordPress type `event`), a page date gets mixed in; left for later.
- Visit Kungsbacka (source `visit-kungsbacka`, region Göteborg: Kungsbacka is in Göteborgsregionen): Sitevision; the sitemap index (`/sitemapindex.xml` → `sitemap1.xml.gz`) lists every event page under `/evenemang/importerade-evenemang/` with `lastmod`; each page has the title, "Datum: 1 januari 2027 Tid: 18.00" and "Fler tillfällen". No categories, so its events are `typesFromText` and the language model reads their types with the one-liner (`events.read_types`); without the model they keep every type and match interests too broadly. The organisers own the texts: facts only.
- Operan: no public API. The site uses a private backend (`webapi.operan.se`, undocumented) and Gasometer for tickets. Ask for a feed.
- **The general venue source** (`lib/sources/venue.ts`, `venueSource(venue, region)` in the registry): a venue as settings: links from list pages (a pattern) or a WordPress type (then its `modified` keeps unchanged pages in the page cache), each page read for schema.org events, else the dates written under its `<h1>` (`lib/sources/written-dates.ts`), one entry per page with its performances and the first ticket-shop link, `skip` for sport and the like, `oneEntryPerTitle` for a page per night, `datesAfter` for where a page writes its own date (Dalhalla: "Information", as its intro names both nights). Cached pages carry the reader's version (`READER` in `venue.ts`): raise it when reading changes, so every page is read once more. It fails clearly when nothing is listed or no page has dates. The job reads four sources at a time (`parallel`).
- Venues without API terms: facts only (title, dates, stage, link to their page); texts and images are protected by copyright, and Swedish catalogue protection (katalogskydd) can cover systematic copying of a whole programme.
- Fetching is by search criteria: only what matches someone is stored. Venues without search are read (their listing), filtered, and only matches kept. One entry per production; individual performances as a list.
- Gothenburg: goteborg.com has a calendar, no open API found.
- spelning.se (a national concert guide, Lyrtech AB): not used. Its about page forbids copying, scraping or automated reading "i större omfattning" and use in another service without written permission (hej@spelning.se). Its pages carry schema.org `MusicEvent` with `typicalAgeRange`; ask them first if it is ever wanted.
- **More sources** (Gothenburg, big stages in Sweden, Nordic capitals): `docs/source-research.md` has the research of 2026-12-31 and the design for many sources.

Tests must use saved sample responses, not call the sources.

## Open questions

1. Should two adults be able to share a person?

## Roadmap

Tick off here when a step is done.

- [x] 1. Check the laptop: git, gh, Docker and the repo's connection to GitHub
- [x] 2. First commit: `CLAUDE.md`, `.gitignore`, `.env.example`
- [x] 3. Dev container with Node, Postgres and Claude Code
- [x] 4. Minimal Next.js app with a first test
- [x] 5. CI on pull requests and protection of `main`
- [x] 6. Fetch and parse events from Visit Stockholm, test-driven (no database yet)
- [x] 7. Deploy to the server: arm64 image to GHCR, health check route, manual updates and rollback (installed 2026-12-30)
- [x] 8. Store events in Postgres, nightly fetch at 04:00 and a fetch button, aging of past events
- [x] 9. More sources, gathered by search criteria: a default profile until people exist, one entry per production with its performances, the job twice a week, reading only what is new where a source can; Fasching, Folkoperan and Dramaten (the rest moved to step 16)
- [x] 10. HTTPS through the existing nginx reverse proxy with our own domain (Google sign-in requires HTTPS). Set up by the server's owner, 2026-12-30.
- [x] 11. Google sign-in. The fetch button requires sign-in.
- [x] 12. People and watch settings according to the mockup. Each person's settings become search criteria; matches are stored per person (with when they were first seen, for "new"); saving the settings starts a fetch for that person.
- ~~13. Automatic updates on the server, with health check and rollback~~ Dropped (2026-12-30): the server is not ours, so releases stay manual (scp, `deploy/README.md`).
- [x] 14. Language model: interprets each person's free text into interests (types and words), shown to the user, and writes a one-liner per event in our own words (from the description, read while fetching but not stored)
- [ ] 15. Cost and quality of searching more by free text and less by Follows, and adjusting the interpretation of the free text based on earlier interest
- [ ] 16. Every other source we can find. Done (PRs #52–#58, to merge): Liljevalchs, Moderna Museet, Bonniers Konsthall, Fotografiska, Millesgården, Kulturhuset i Ytterjärna, Kulturhuset Stadsteatern (a general schema.org reader; its first full read spread over several runs, then only pages the sitemap says have changed), and regions with follows from elsewhere (#60). Left: Kungliga Musikhögskolan (KMH, `kmh.se`: its concerts, many free; not looked at yet, the user's suggestion 2026-12-30), newsletters for Ticketmaster and Live Nation (no API key for us), Tickster (key requested), Operan (ask for a feed), Gothenburg (no open API) and more
- [ ] 18. Regions and many sources, as in `docs/source-research.md`: a home region per person (Stor-Stockholm or Göteborgsregionen), follows only in Sverige and Norden; a general venue source, shared date reading, the page cache and sources in parallel; the fetch shown as progress; sources per account (a gear on the fetch panel); a "Nya" tab on a person's events. Then the sources: KMH, Orionteatern, Konserthuset, Göta Lejon, Cirkus; goteborg.com, GöteborgsOperan, Göteborgs Symfoniker, Pustervik, Liseberg; the big stages (Stockholm Live, Got Event, Malmö Arena, Malmö Live, Dalhalla, Sofiero and one or two per city); the Nordic arenas
- [ ] 17. Look for more sources now and then: venues, schools, festivals and ticket services in Stockholm (and Gothenburg) that the family would want, each checked for an API, terms and `robots.txt` before it is added as in step 16
