# Production image. Built for linux/arm64 in GitHub Actions (see .github/workflows/).

FROM node:26.15.1-trixie-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# 1. Install the pinned packages. Cached until package-lock.json changes.
FROM base AS deps
COPY package.json package-lock.json .npmrc ./
RUN npm ci

# 2. Build the app. next.config.ts has output "standalone".
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# 3. Run: only the standalone server and static files, no dev packages.
FROM base AS run
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Job scripts (bundled by esbuild) and the migrations they apply.
COPY --from=build --chown=node:node /app/dist/jobs ./dist/jobs
COPY --from=build --chown=node:node /app/drizzle ./drizzle

USER node
EXPOSE 3000

# The slim image has no curl, so Node itself asks the health route.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# Bring the database up to date, then start the web server.
# exec makes the server the main process, so it gets stop signals directly.
CMD ["sh", "-c", "node dist/jobs/migrate.mjs && exec node server.js"]
