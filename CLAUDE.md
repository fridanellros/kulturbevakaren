# Kulturbevakaren

## Pick up here (updated 2026-12-29)

Update or remove this section when the items are done.

**For you:**

1. Rebuild the dev container once the dev-port PR is merged, so `npm run dev` opens at http://localhost:3000 in the laptop's browser.
2. Whenever you like (nothing waits for it): install on the Pi as described in `deploy/README.md` and paste the output of `curl http://localhost:8082/api/health` on the Pi to Claude. `"database":"ok"` means step 7 can be ticked off. The stack can also be tried on the laptop first (same guide).

**Next: 8c, the fetch button**, the last part of step 8. Then step 9, more sources.

- A Server Action on the home page, under the heading for now (it moves below the person cards in step 12). Label "Hämta evenemang nu".
- Shows the last run from `fetch_runs`: when, status, new/updated/deleted, and the result per source. The button is disabled while a run is going; a run that is skipped because of the lock says so.
- A `running` row older than about 10 minutes is shown as interrupted (it happens if the database fails mid-run, since the row is never updated).
- Anyone on the home network can press it until sign-in exists; step 11 makes it require sign-in.

**Context for Claude:**

- Done in step 8: 8a storage (#13), 8b nightly job and server stack (#14), config and source registry (#15).
- Ruleset "Protect main": PR required, checks `ci` and `image` must pass, branches need not be up to date, no force push or deletion.
- `gh pr edit` fails on a GitHub CLI bug (Projects classic). Change a PR's title or body with `gh api -X PATCH repos/{owner}/{repo}/pulls/<n> -f title=… -f body=…`.
- The dev container has no Docker and no Python. Script with Node or shell. The image is built and smoke-tested only in CI (the `image` job, on arm64, next to a throwaway Postgres).
- Tests need the dev container's Postgres and `DATABASE_URL` in `.env`; the test database `<name>_test` is created and migrated automatically.
- TypeScript is held at 6.0.x because `typescript-eslint` does not support 7; Dependabot ignores it. Dependabot also ignores Postgres major versions (upgrade deliberately, including the service image in `.github/workflows/ci.yml`).
- esbuild's install script is denied in `package.json` (`allowScripts`); it is not needed. `npm audit` shows 4 moderate findings in an old esbuild inside `drizzle-kit`, a dev-only tool; left for Dependabot.
- Job scripts in `jobs/` are bundled by esbuild to ESM with a `createRequire` banner (for `pg`) and run in the image as `node dist/jobs/*.mjs`.
- Server secrets and the sign-in allow-list (`ALLOWED_EMAILS`, two test users) are only in `deploy/.env`. Never put those addresses in code, tests, commits or PRs.

## About the project

Mobile-friendly web app that watches for cultural events on behalf of a family. The user signs in with Google, adds people (themselves and others) and sees events that suit each of them.

The project has two purposes: a useful product, and learning modern AI-assisted development in a professional way. Work as in an enterprise project, but keep the solutions reasonably small.

## About the user

Experienced developer (web and embedded) who has not coded for 8 years. New to modern frontend.

- Reply in English.
- Take one step at a time. Say what we are doing and why before doing it.
- Briefly explain new tools and concepts the first time they come up.

## Decided

- Public GitHub repo.
- All development happens in a dev container. Installing Node on the laptop is not a requirement.
- Test-driven development.
- CI/CD with GitHub Actions.
- Hosted on our own local server with our own domain.
- Google sign-in. Everyone who is allowed to sign in can create their own people.

## Stack

- Next.js + TypeScript, as a PWA
- Postgres in its own container
- Google sign-in through an existing library, with a list of allowed email addresses
- Docker Compose on the server. First plain HTTP in the home network, later HTTPS through the server's existing nginx reverse proxy (roadmap step 10)
- Vitest for logic, integration tests against a real Postgres, Playwright for complete flows
- Nightly job that fetches, stores and matches events
- Artists are matched with ordinary search, free text with a language model via API (paid separately)

Formatting: Prettier. Linting: ESLint with `eslint-config-next` (step 5). ORM: Drizzle with the `pg` driver, migrations in `drizzle/` (step 8).

Not chosen yet: auth library, how the server is reached from outside. Suggest and briefly justify when the choice is needed.

## Development environment

- Laptop: HP EliteBook 8470w, 8 GB RAM, Ubuntu 26.04. Keep the containers lean on memory.
- `.devcontainer/` describes the environment: one container for the app and tools, one for Postgres.
- Claude Code is first started on the laptop to create the dev container. After that it runs inside the container.
- Pin the versions of Node, Postgres and packages.

## Server

- Raspberry Pi, arm64 (aarch64), Raspberry Pi OS. Docker and Docker Compose installed; container stacks are run by systemd.
- The app listens on port 8082 and is only reached from the home network until HTTPS is in place.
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
- **CD:** after a merge to `main`, a container image is built and pushed to GitHub Container Registry (public image). For now the server is updated by hand, as described in `deploy/README.md`, and rolled back by picking an earlier image tag. Later (roadmap step 13) the server pulls new versions itself, runs a health check and rolls back to the previous version on failure.
- Do not use a self-hosted GitHub runner on the home server. The repo is public, so an outsider's pull request could then run code inside the home network.

## Configuration and graceful degradation

- All settings are read and checked in `lib/config.ts`. Every key must be in `.env.example` and `deploy/.env.example` (a test checks it). Server secrets live in `deploy/.env`, which is copied to the server and never committed.
- Required settings (database): the app refuses to start and names what is missing. Feature settings (a source's key): only that feature is switched off and `/api/health` says why. Security settings (sign-in): fail closed.
- What a source is lives in code (`lib/sources/registry.ts`); its keys and the `DISABLED_SOURCES` kill switch live in the environment; which sources a user wants will live in the database.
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
- **Types** (Typer): theatre, circus, musical, opera, dance, concert, exhibition, film, stand-up.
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
- Tickster: event API v1.0. https://developer.tickster.com/documentation/events/1.0 Check the terms for getting a key.
- Ticketmaster Discovery API: 5,000 calls per day by default. https://developer.ticketmaster.com Check Swedish coverage. The International Discovery API does not issue new keys.
- Venues' own programmes (Dramaten, Operan, Kulturhuset Stadsteatern and others): no API found. Check the terms before importing.
- Gothenburg: goteborg.com has a calendar, no open API found.

Tests must use saved sample responses, not call the sources.

## Open questions

1. Should two adults be able to share a person?
2. Instant notification, weekly email or only in the app?
3. Should the free text set the types automatically?
4. Suggestion, not approved: move Sources from the person to the account, all enabled from the start.

## Roadmap

Tick off here when a step is done.

- [x] 1. Check the laptop: git, gh, Docker and the repo's connection to GitHub
- [x] 2. First commit: `CLAUDE.md`, `.gitignore`, `.env.example`
- [x] 3. Dev container with Node, Postgres and Claude Code
- [x] 4. Minimal Next.js app with a first test
- [x] 5. CI on pull requests and protection of `main`
- [x] 6. Fetch and parse events from Visit Stockholm, test-driven (no database yet)
- [ ] 7. Deploy to the server over HTTP in the home network: arm64 image to GHCR, health check route, manual updates and rollback (built; waiting for the install on the Pi)
- [ ] 8. Store events in Postgres, nightly fetch at 04:00 and a fetch button, aging of past events (storage, nightly job, config and source registry done; fetch button left)
- [ ] 9. More sources through the source registry: check the terms, coverage and keys of Tickster, Ticketmaster and the venues' own programmes, then add them one per PR with saved sample responses
- [ ] 10. HTTPS through the existing nginx reverse proxy with our own domain (Google sign-in requires HTTPS)
- [ ] 11. Google sign-in. The fetch button requires sign-in.
- [ ] 12. People and watch settings according to the mockup
- [ ] 13. Automatic updates on the server, with health check and rollback
- [ ] 14. Free-text matching and notifications
