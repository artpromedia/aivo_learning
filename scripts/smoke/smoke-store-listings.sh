#!/usr/bin/env bash
# =============================================================================
# smoke-store-listings.sh — release smoke for the web App Store / Google Play
# actions (store LISTING URLs).
#
# The web app renders a store action only for a verified-shape listing URL
# supplied at runtime (AIVO_APP_STORE_URL / AIVO_PLAY_STORE_URL, ConfigMap
# aivo-app-links-env). This gate checks that what was configured is real:
#
#   1. SHAPE  — the same rule as @aivo/mobile-store-contract
#              validateStoreListingUrl: https, the real store host, the store's
#              listing path, and (Play) exactly the canonical Android package
#              parsed from the contract source. A malformed value FAILS.
#   2. PROBE  — a bounded GET of the listing (redirects followed, max 3): a
#              4xx/5xx, a transport failure, or a redirect that lands on a
#              host other than the store's own FAILS (the listing is not live,
#              or not ours).
#   3. PAGE   — optional: with STORE_LISTINGS_PAGE_URL / --page-url set, the
#              rendered marketing page is fetched and every store anchor
#              (`<a … data-store="apple|google" …>`) must point at exactly the
#              configured URL; a configured store with no rendered anchor, or
#              a rendered anchor for an unconfigured store, FAILS (the
#              configuration did not reach the pod, or the UI is lying).
#
# A store that is intentionally ABSENT (empty variable) is reported as SKIP
# and never fails the run — one-store availability is allowed by the product
# contract, and the web app renders nothing for that store.
#
# Env (configured values; the workflow passes the GitHub Variables):
#   AIVO_APP_STORE_URL, AIVO_PLAY_STORE_URL
#   STORE_LISTINGS_PAGE_URL   optional rendered page to cross-check
#   STORE_PROBE_ORIGIN_APPLE  test-harness override of https://apps.apple.com
#   STORE_PROBE_ORIGIN_GOOGLE test-harness override of https://play.google.com
#   SMOKE_TIMEOUT             per-request timeout (default 15s)
#
# Usage:
#   smoke-store-listings.sh [--env staging|production] [--page-url URL] [--timeout N]
#
# Requires: curl, sed, grep.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
STORE_CONTRACT_SRC="${STORE_CONTRACT_SRC:-${REPO_ROOT}/packages/mobile-store-contract/src/index.ts}"

ENVIRONMENT="${ENVIRONMENT:-production}"
PAGE_URL="${STORE_LISTINGS_PAGE_URL:-}"
TIMEOUT="${SMOKE_TIMEOUT:-15}"

usage() {
  cat >&2 <<'EOF'
Usage: smoke-store-listings.sh [--env staging|production] [--page-url URL] [--timeout N]
EOF
}
die() { echo "ERROR: $*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --env)      ENVIRONMENT="${2:-}"; shift 2 ;;
    --page-url) PAGE_URL="${2:-}"; shift 2 ;;
    --timeout)  TIMEOUT="${2:-}"; shift 2 ;;
    -h|--help)  usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

command -v curl >/dev/null 2>&1 || die "curl is required"
case "${ENVIRONMENT}" in staging|production) : ;; *) die "--env must be staging|production" ;; esac
[ -f "${STORE_CONTRACT_SRC}" ] || die "store contract source not found: ${STORE_CONTRACT_SRC}"

# Parse `export const NAME = "value"` literals so expected identities come from
# the canonical registry, never fresh literals.
ts_const() { # <const-name> <file>
  sed -n -E "s/^export const $1 = \"([^\"]+)\".*/\1/p" "$2" | head -n 1
}
APPLE_HOST="$(ts_const APP_STORE_LISTING_HOST "${STORE_CONTRACT_SRC}")"
PLAY_HOST="$(ts_const PLAY_STORE_LISTING_HOST "${STORE_CONTRACT_SRC}")"
PLAY_PATH="$(ts_const PLAY_STORE_LISTING_PATH "${STORE_CONTRACT_SRC}")"
ANDROID_PACKAGE="$(ts_const ANDROID_PACKAGE_NAME "${STORE_CONTRACT_SRC}")"
[ -n "${APPLE_HOST}" ]      || die "could not parse APP_STORE_LISTING_HOST from ${STORE_CONTRACT_SRC}"
[ -n "${PLAY_HOST}" ]       || die "could not parse PLAY_STORE_LISTING_HOST from ${STORE_CONTRACT_SRC}"
[ -n "${PLAY_PATH}" ]       || die "could not parse PLAY_STORE_LISTING_PATH from ${STORE_CONTRACT_SRC}"
[ -n "${ANDROID_PACKAGE}" ] || die "could not parse ANDROID_PACKAGE_NAME from ${STORE_CONTRACT_SRC}"

re_escape() { printf '%s' "$1" | sed 's/[.\\/]/\\&/g'; }
APPLE_HOST_RE="$(re_escape "${APPLE_HOST}")"
PLAY_HOST_RE="$(re_escape "${PLAY_HOST}")"
PLAY_PATH_RE="$(re_escape "${PLAY_PATH}")"
PKG_RE="$(re_escape "${ANDROID_PACKAGE}")"

FAILURES=()
PASSED=()
SKIPPED=()

echo "=== smoke-store-listings (env=${ENVIRONMENT}) ==="
echo "  expecting Apple host ${APPLE_HOST}; Play host ${PLAY_HOST}${PLAY_PATH}?id=${ANDROID_PACKAGE} (from mobile-store-contract)"

# shape_ok <store> <url> -> 0 when the value has the store's listing shape.
shape_ok() {
  case "$1" in
    apple)  printf '%s' "$2" | grep -Eiq "^https://${APPLE_HOST_RE}/([a-z]{2}/)?app/([a-z0-9][a-z0-9-]*/)?id[0-9]{6,}/?$" ;;
    google) printf '%s' "$2" | grep -Eq  "^https://${PLAY_HOST_RE}${PLAY_PATH_RE}\?id=${PKG_RE}(&[A-Za-z]+=[A-Za-z0-9_.-]+)*$" ;;
  esac
}

# probe_url <store> <url>: substitutes the harness origin when set, follows at
# most 3 redirects, and requires a 2xx whose final URL is still on the store host.
probe_url() {
  local store="$1" url="$2" origin_override="" probe="$2" host_expected="$3"
  case "${store}" in
    apple)  origin_override="${STORE_PROBE_ORIGIN_APPLE:-}" ;;
    google) origin_override="${STORE_PROBE_ORIGIN_GOOGLE:-}" ;;
  esac
  if [ -n "${origin_override}" ]; then
    probe="${origin_override%/}${url#https://${host_expected}}"
    host_expected="$(printf '%s' "${origin_override}" | sed -E 's#^https?://##; s#/.*$##')"
  fi
  local out code effective ehost
  out="$(curl -sS -L --max-redirs 3 --max-time "${TIMEOUT}" -o /dev/null \
    -A "Mozilla/5.0 (compatible; AIVO release smoke)" \
    -w '%{http_code}\t%{url_effective}' "${probe}" 2>/dev/null || printf '000\t')"
  code="${out%%$'\t'*}"
  effective="${out#*$'\t'}"
  ehost="$(printf '%s' "${effective}" | sed -E 's#^https?://##; s#/.*$##')"
  if [ "${ehost}" != "${host_expected}" ]; then
    FAILURES+=("store-listing ${store}: ${url} ended on host '${ehost:-<none>}' (want ${host_expected}) — redirected off-store or unreachable")
    echo "FAIL store-listing ${store} off-store redirect [${code}] -> ${effective:-<none>}" >&2
    return 1
  fi
  case "${code}" in
    2??) return 0 ;;
    *)
      FAILURES+=("store-listing ${store}: ${url} returned ${code} (want 2xx) — the listing is not live")
      echo "FAIL store-listing ${store} [${code}]" >&2
      return 1 ;;
  esac
}

# rendered_hrefs <store> <html-file>: hrefs of the page's anchors for that store.
rendered_hrefs() {
  grep -oE "<a [^>]*data-store=\"$1\"[^>]*>" "$2" 2>/dev/null \
    | sed -n -E 's/.*href="([^"]*)".*/\1/p' \
    | sed 's/&amp;/\&/g' || true
}

check_store() { # <store> <var-name> <value> <host>
  local store="$1" var="$2" value="$3" host="$4"
  if [ -z "${value}" ]; then
    SKIPPED+=("${store}")
    echo "SKIP store-listing ${store}: ${var} not configured — the ${store} action is intentionally absent (fail closed)"
    return 0
  fi
  if ! shape_ok "${store}" "${value}"; then
    FAILURES+=("store-listing ${store}: ${var} is set but is not a valid ${host} listing URL (shape) — the web app would render nothing for it")
    echo "FAIL store-listing ${store} shape" >&2
    return 0
  fi
  if probe_url "${store}" "${value}" "${host}"; then
    PASSED+=("${store}")
    echo "PASS store-listing ${store} (${value})"
  fi
}

check_store apple  AIVO_APP_STORE_URL  "${AIVO_APP_STORE_URL:-}"  "${APPLE_HOST}"
check_store google AIVO_PLAY_STORE_URL "${AIVO_PLAY_STORE_URL:-}" "${PLAY_HOST}"

# Optional rendered-page cross-check.
if [ -n "${PAGE_URL}" ]; then
  echo
  echo "=== rendered store actions (${PAGE_URL}) ==="
  page_body="$(mktemp)"
  page_code="$(curl -sS -L --max-redirs 3 --max-time "${TIMEOUT}" -o "${page_body}" -w '%{http_code}' "${PAGE_URL}" 2>/dev/null || echo 000)"
  if [ "${page_code}" != "200" ]; then
    FAILURES+=("store-listing page: ${PAGE_URL} returned ${page_code} — cannot verify rendered store actions")
    echo "FAIL store-listing page [${page_code}]" >&2
  else
    for store in apple google; do
      case "${store}" in
        apple)  configured="${AIVO_APP_STORE_URL:-}" ;;
        google) configured="${AIVO_PLAY_STORE_URL:-}" ;;
      esac
      mapfile -t hrefs < <(rendered_hrefs "${store}" "${page_body}")
      if [ -z "${configured}" ]; then
        if [ "${#hrefs[@]}" -gt 0 ]; then
          FAILURES+=("store-listing page: ${store} action rendered (${hrefs[0]}) although no ${store} listing is configured")
          echo "FAIL store-listing page unexpected ${store} action" >&2
        else
          echo "PASS store-listing page: no ${store} action rendered (not configured)"
        fi
        continue
      fi
      if [ "${#hrefs[@]}" -eq 0 ]; then
        FAILURES+=("store-listing page: ${store} listing is configured but no ${store} action is rendered — the value did not reach the web pods (ConfigMap / restart)")
        echo "FAIL store-listing page missing ${store} action" >&2
        continue
      fi
      page_ok=1
      for h in "${hrefs[@]}"; do
        if [ "${h%/}" != "${configured%/}" ]; then
          FAILURES+=("store-listing page: ${store} action points at '${h}' but the configured listing is '${configured}'")
          echo "FAIL store-listing page ${store} href mismatch" >&2
          page_ok=0
        fi
      done
      [ "${page_ok}" = "1" ] && echo "PASS store-listing page: ${store} action(s) point at the configured listing"
    done
  fi
  rm -f "${page_body}"
fi

echo
echo "==================== store-listings summary (${ENVIRONMENT}) ===================="
echo "verified: ${PASSED[*]:-<none>}  skipped (not configured): ${SKIPPED[*]:-<none>}"
if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo "FAILURES:" >&2
  for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
echo "OK: every configured store listing is live on its store host; absent stores render nothing."
