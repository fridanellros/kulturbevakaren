# Kulturbevakaren

Mobile-friendly web app that watches for cultural events on behalf of a family.

## Development

Everything runs in the dev container (`.devcontainer/`). Inside it:

```sh
npm ci               # install the pinned packages
npm run dev          # start the dev server on http://localhost:3000
npm test             # run the tests once (npm run test:watch to keep watching)
npm run typecheck    # TypeScript type checking
npm run format       # format all files with Prettier
npm run build        # production build
```
