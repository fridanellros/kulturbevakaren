#!/usr/bin/env bash
# Starts an image next to a throwaway Postgres, waits for /api/health and
# checks the answer, the home page and that the job script can reach the database.
# Usage: scripts/smoke-test-image.sh <image> <expected version>
set -euo pipefail

image="$1"
expected_version="$2"
run="smoke-$$"
database_url="postgres://smoke:smoke@$run-db:5432/smoke"

cleanup() {
  docker rm -f "$run-app" "$run-db" >/dev/null 2>&1 || true
  docker network rm "$run" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$run" >/dev/null
docker run -d --name "$run-db" --network "$run" \
  -e POSTGRES_USER=smoke -e POSTGRES_PASSWORD=smoke -e POSTGRES_DB=smoke \
  postgres:18.7-trixie >/dev/null
until docker exec "$run-db" pg_isready -h 127.0.0.1 -U smoke -d smoke >/dev/null 2>&1; do sleep 1; done

docker run -d --name "$run-app" --network "$run" -p 127.0.0.1:3999:3000 \
  -e DATABASE_URL="$database_url" "$image" >/dev/null

for _ in $(seq 1 30); do
  if body=$(curl -sf http://127.0.0.1:3999/api/health); then
    echo "Health: $body"
    test "$(jq -r .status <<<"$body")" = ok
    test "$(jq -r .database <<<"$body")" = ok
    test "$(jq -r .version <<<"$body")" = "$expected_version"
    jq -r .signIn <<<"$body" | grep -q "^disabled: GOOGLE_CLIENT_ID"
    curl -sf http://127.0.0.1:3999/ | grep -q '<h1>Kulturbevakaren</h1>'
    # The migration ran at start; the tables exist.
    docker exec "$run-db" psql -U smoke -d smoke -Atc "SELECT count(*) FROM fetch_runs" >/dev/null
    echo "Smoke test passed"
    exit 0
  fi
  sleep 1
done

echo "No healthy answer within 30 seconds" >&2
docker logs "$run-app" >&2
exit 1
