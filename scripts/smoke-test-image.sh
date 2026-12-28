#!/usr/bin/env bash
# Starts an image, waits for /api/health and checks the answer.
# Usage: scripts/smoke-test-image.sh <image> <expected version>
set -euo pipefail

image="$1"
expected_version="$2"
name="smoke-$$"

docker run -d --name "$name" -p 127.0.0.1:3999:3000 "$image" >/dev/null
trap 'docker rm -f "$name" >/dev/null' EXIT

for _ in $(seq 1 30); do
  if body=$(curl -sf http://127.0.0.1:3999/api/health); then
    echo "Health: $body"
    test "$(jq -r .status <<<"$body")" = ok
    test "$(jq -r .version <<<"$body")" = "$expected_version"
    curl -sf http://127.0.0.1:3999/ | grep -q '<h1>Kulturbevakaren</h1>'
    echo "Smoke test passed"
    exit 0
  fi
  sleep 1
done

echo "No healthy answer within 30 seconds" >&2
docker logs "$name" >&2
exit 1
