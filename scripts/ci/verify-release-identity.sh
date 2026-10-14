#!/usr/bin/env bash
#
# M01 — verify the SERVED marketing/web artifact is the intended release, by
# its build IDENTITY, never by page appearance.
#
# The web app exposes a privacy-safe release marker at `/api/release`
# ({ "sha": "<git sha>", "builtAt": "<iso>" }) baked in at build time. After an
# authorized publication we fetch it (cache-busted) and confirm it matches the
# SHA that was promoted. A source-green/old-live mismatch — the exact M01
# defect where the homepage kept serving stale copy — fails here.
#
# We do NOT scrape page text: appearance can lag caches or differ by config,
# and "looks new" is not "is the new build".
set -euo pipefail

: "${EXPECTED_SHA:?EXPECTED_SHA required}"
: "${WEB_BASE_URL:?WEB_BASE_URL required}"

log() { echo "[verify-release-identity] $*" >&2; }
fail() { log "FAIL: $*"; exit 1; }

# Normalise to short SHA for comparison (accept full or short on either side).
short() { printf '%s' "$1" | tr 'A-Z' 'a-z' | cut -c1-12; }
EXPECTED_SHORT="$(short "$EXPECTED_SHA")"

fetch_sha() {
  # Cache-bust so a stale edge copy cannot masquerade as the new build.
  local url
  url="${WEB_BASE_URL%/}/api/release?cb=$(date +%s)$RANDOM"
  local body
  body="$(curl -fsS --max-time 20 -H 'cache-control: no-cache' "$url" 2>/dev/null || true)"
  [ -n "$body" ] || return 1
  # Extract "sha":"..." without assuming jq is present.
  printf '%s' "$body" | grep -o '"sha"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed 's/.*"\([^"]*\)"$/\1/'
}

log "Expecting served release sha ~ ${EXPECTED_SHORT} at ${WEB_BASE_URL}"

# Poll briefly for cache invalidation to settle after publish.
served=""
for attempt in 1 2 3 4 5 6; do
  served="$(fetch_sha || true)"
  if [ -n "$served" ]; then
    if [ "$(short "$served")" = "$EXPECTED_SHORT" ]; then
      log "OK: served release ${served} matches intended ${EXPECTED_SHORT}."
      exit 0
    fi
    log "attempt $attempt: served=${served} (want ${EXPECTED_SHORT}) — waiting for cache invalidation…"
  else
    log "attempt $attempt: /api/release did not return a sha yet…"
  fi
  sleep 15
done

if [ -z "$served" ]; then
  fail "could not read a release identity marker from ${WEB_BASE_URL}/api/release — the served artifact's build identity is unverifiable (never infer it from page appearance). Ensure the web build exposes the marker."
fi
fail "served release '${served}' does not match the intended '${EXPECTED_SHORT}' after publication — the live site is still serving a different build (stale cache or a failed frontend rollout)."
