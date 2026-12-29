# Kulturbevakaren

Mobile-friendly web app that watches for cultural events on behalf of a family.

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

## CI

Every pull request runs `.github/workflows/ci.yml`: format check, lint, type check, tests and build. `main` is protected and only accepts changes through a pull request with green CI.

TypeScript is held at 6.x because `typescript-eslint` does not support TypeScript 7 yet.

## Database

The schema is in `lib/db/schema.ts` (Drizzle). After changing it, run `npm run db:generate -- --name <what_changed>` and commit the new SQL file in `drizzle/`; read it first.

The tests run against the dev container's Postgres, in a separate database (`<name>_test`) that the test setup creates and migrates by itself. `DATABASE_URL` must be set in `.env` (see `.env.example`).
