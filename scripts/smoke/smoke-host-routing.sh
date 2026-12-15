#!/usr/bin/env bash
# =============================================================================
# smoke-host-routing.sh
# -----------------------------------------------------------------------------
# Verifies the public host -> app routing declared in ci/components.json:
#
#   .hostRouting       live host -> component (MUST serve that app, HTTP 200,
#                      not a default-backend / 404).
#   .hostRoutingGaps   hosts whose backend has NO deployable app in this repo AND
#                      are not served externally. The gate FAILS if any answers as
#                      "live" (a real 200 from a backing app) — that is a
#                      deployment-integrity finding (a ghost route pointing at
#                      nothing we deploy).
#   .hostRoutingExternal
#                      hosts served by the EXTERNAL *.aivolearning.com marketing
#                      origin, not by this repo. A 200 is EXPECTED, so the status
#                      code never fails the gate; but the gate FAILS if one of
#                      THIS repo's app markers answers there (a repo app wrongly
#                      claiming a marketing host).
#   .hostRoutingAccessGated
#                      subset of .hostRouting that Cloudflare Access gates at the
#                      edge (admin.aivolearning.com). Without credentials the
#                      edge answers a 302 to the Access login before the app is
#                      reached, so these hosts are probed with a Cloudflare
#                      service token from CF_ACCESS_CLIENT_ID /
#                      CF_ACCESS_CLIENT_SECRET (GitHub secrets
#                      PLATFORM_GATE_CF_ACCESS_CLIENT_ID / _SECRET) and must
#                      still answer 200 with the app marker and HSTS. A missing
#                      token, or a token Access does not accept, FAILS the run
#                      with a message naming the cause; an unauthenticated
#                      non-200 never passes.
#   .hostPathRedirects per-PATH canonical-host redirects: each listed path on
#                      the host MUST answer the declared permanent status (308)
#                      with Location = <target><path>. Also asserts the query
#                      allowlist on the /signin hop (plan survives, email is
#                      stripped) and that the Clerk session-exchange endpoint
#                      answers 404 on non-canonical hosts.
#
# Identity check: each live host's health endpoint should return 200 and, where
# the app exposes one, a deployment "marker" distinct from other hosts. We treat
# an nginx default-backend / 404 / 503 as "wrong app".
#
# TLS + security headers: for production we assert HSTS
# (Strict-Transport-Security) is present on each live host. Missing HSTS on a
# production host fails the run.
#
# App-links association files (store-submission contract): probes the AASA
# (/.well-known/apple-app-site-association) and Digital Asset Links
# (/.well-known/assetlinks.json) endpoints on the canonical app-links host.
# Expected identities are PARSED from packages/mobile-store-contract/src/index.ts
# (the ONE typed source of truth) — never re-declared here. Fail-closed in BOTH
# environments: a redirect, wrong MIME, invalid JSON, the APPLETEAMID
# placeholder, an appID not ending in the iOS bundle id, a wrong Android
# package, an EMPTY fingerprint list, or a missing handle_all_urls relation all
# FAIL the run. Staging serving the placeholder today is a FAILURE by design —
# these are release blockers, not warnings.
#   APP_LINKS_BASE_URL  override the probed origin (test harness / pre-DNS);
#                       default https://<APP_LINKS_HOST from the contract>.
#
# Usage:
#   smoke-host-routing.sh [--env staging|production] [--resolve-to <ingress-ip>]
#                         [--timeout N]
#
#   --resolve-to <ip>  curl --resolve <host>:443:<ip> so you can test against a
#                      specific ingress IP (and a forged-Host probe) before DNS
#                      cutover. TLS verification is kept on; pass a cert that
#                      matches the host (or the run will correctly fail closed).
#
# Requires: curl, jq.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
COMPONENTS_JSON="${COMPONENTS_JSON:-${REPO_ROOT}/ci/components.json}"

ENVIRONMENT="${ENVIRONMENT:-production}"
RESOLVE_TO=""
TIMEOUT="${SMOKE_TIMEOUT:-15}"

usage() {
  cat >&2 <<'EOF'
Usage: smoke-host-routing.sh [--env staging|production] [--resolve-to <ingress-ip>] [--timeout N]
EOF
}
die() { echo "ERROR: $*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --env)        ENVIRONMENT="${2:-}"; shift 2 ;;
    --resolve-to) RESOLVE_TO="${2:-}"; shift 2 ;;
    --timeout)    TIMEOUT="${2:-}"; shift 2 ;;
    -h|--help)    usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

command -v jq >/dev/null 2>&1 || die "jq is required"
command -v curl >/dev/null 2>&1 || die "curl is required"
[ -f "${COMPONENTS_JSON}" ] || die "components.json not found: ${COMPONENTS_JSON}"
case "${ENVIRONMENT}" in staging|production) : ;; *) die "--env must be staging|production" ;; esac

# Build curl args, honoring --resolve-to.
curl_for() { # host -> echoes extra curl args
  if [ -n "${RESOLVE_TO}" ]; then
    printf -- '--resolve\n%s:443:%s\n' "$1" "${RESOLVE_TO}"
  fi
}

# Cloudflare Access service token for the gated hosts. Handed to curl as a
# config file on stdin (-K -), never as a command-line argument, so it does not
# show in ps output or in shell tracing; values are never printed.
mapfile -t ACCESS_GATED_HOSTS < <(jq -r '(.hostRoutingAccessGated // {}) | keys[] | select(. != "_comment")' "${COMPONENTS_JSON}")
is_access_gated() { # host
  local h
  for h in "${ACCESS_GATED_HOSTS[@]}"; do [ "${h}" = "$1" ] && return 0; done
  return 1
}
curl_cfg_quote() { local v="${1//\\/\\\\}"; printf '%s' "${v//\"/\\\"}"; }
access_curl_config() {
  printf 'header = "CF-Access-Client-Id: %s"\n' "$(curl_cfg_quote "${CF_ACCESS_CLIENT_ID}")"
  printf 'header = "CF-Access-Client-Secret: %s"\n' "$(curl_cfg_quote "${CF_ACCESS_CLIENT_SECRET}")"
}
ACCESS_TOKEN_HINT="set the GitHub secrets PLATFORM_GATE_CF_ACCESS_CLIENT_ID and PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET (exported here as CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET) to a Cloudflare service token included in a Service Auth policy on the host's Access application (infra/cloudflare/README.md)"

# Last value of one response header in a `curl -D` dump; empty when the header
# is absent or the file is missing. It never fails. Under `set -euo pipefail` a
# bare `grep` with no match inside $(...) ends the script on the spot, before
# the FAIL line and the summary are printed: production run 126 (2026-12-15)
# stopped that way, with no status code in the log, when the Access-gated host
# answered a non-200 that carried no Location header.
header_value() { # header-name dump-file
  { grep -i "^$1:" "$2" 2>/dev/null || true; } | tail -n 1 | sed -E 's/^[^:]*:[[:space:]]*//' | tr -d '\r'
}
# The few response facts that tell the edge from the app, none of them secret.
response_origin() { # dump-file
  local server mitigated
  server="$(header_value server "$1")"
  mitigated="$(header_value cf-mitigated "$1")"
  printf 'server=%s%s' "${server:-<none>}" "${mitigated:+, cf-mitigated=${mitigated}}"
}

FAILURES=()
PASSED=()

echo "=== smoke-host-routing (env=${ENVIRONMENT}) ==="
[ -n "${RESOLVE_TO}" ] && echo "  resolving all hosts to ingress IP ${RESOLVE_TO}"

# --- live host routing -------------------------------------------------------
mapfile -t LIVE_HOSTS < <(jq -r '.hostRouting | keys[]' "${COMPONENTS_JSON}")
declare -A MARKERS=()

for host in "${LIVE_HOSTS[@]}"; do
  comp="$(jq -r --arg h "${host}" '.hostRouting[$h]' "${COMPONENTS_JSON}")"

  mapfile -t resolve_args < <(curl_for "${host}")

  # Determine a health path: webapp components expose /api/health.
  health="$(jq -r --arg c "${comp}" '(.components[]|select(.name==$c)|.health) // "/api/health"' "${COMPONENTS_JSON}")"
  url="https://${host}${health}"

  access_cfg=""
  gated=0
  if is_access_gated "${host}"; then
    gated=1
    if [ -z "${CF_ACCESS_CLIENT_ID:-}" ] || [ -z "${CF_ACCESS_CLIENT_SECRET:-}" ]; then
      FAILURES+=("${host} -> ${comp}: host is behind Cloudflare Access and no service token is configured; ${ACCESS_TOKEN_HINT}")
      echo "FAIL ${host} (${comp}) Cloudflare Access service token missing" >&2
      continue
    fi
    access_cfg="$(access_curl_config)"
  fi

  body_file="$(mktemp)"; hdr_file="$(mktemp)"
  code="$(curl -K - -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" \
    -D "${hdr_file}" -o "${body_file}" -w '%{http_code}' "${url}" <<<"${access_cfg}" || echo 000)"

  if [ "${code}" != "200" ]; then
    location="$(header_value location "${hdr_file}")"
    if [ "${gated}" = "1" ] && [[ "${location}" =~ \.cloudflareaccess\.com|/cdn-cgi/access/ ]]; then
      FAILURES+=("${host} -> ${comp}: stopped at the Cloudflare Access login (${code}); the service token is wrong, expired, revoked, or not included in a Service Auth policy on the host's Access application (infra/cloudflare/README.md)")
      echo "FAIL ${host} (${comp}) [${code}] Cloudflare Access refused the service token" >&2
    elif [ "${gated}" = "1" ] && { [ "${code}" = "401" ] || [ "${code}" = "403" ]; }; then
      # Refused, with no redirect to the Access login. The app's health route
      # is exempt from the app's own Access check (apps/platform-admin
      # middleware), so with a token presented a 401/403 here was given in
      # front of the app. Say so, with the status.
      origin="$(response_origin "${hdr_file}")"
      FAILURES+=("${host} -> ${comp}: ${url} returned ${code} with the service token presented and no redirect to the Access login (${origin}). The app's health route is not behind the app's own Access check, so this answer came from in front of the app. Check that the secrets hold the token's bare Client ID and Client Secret (not the whole header lines) and that the token is not expired or revoked; ${ACCESS_TOKEN_HINT}")
      echo "FAIL ${host} (${comp}) [${code}] refused in front of the app with the service token presented (${origin})" >&2
    else
      FAILURES+=("${host} -> ${comp}: ${url} returned ${code} (want 200; possible default-backend/404; $(response_origin "${hdr_file}"))")
      echo "FAIL ${host} (${comp}) [${code}]" >&2
    fi
    rm -f "${body_file}" "${hdr_file}"; continue
  fi

  # Reject obvious wrong-app responses (nginx default backend).
  if grep -qiE 'default backend - 404|nginx' "${body_file}" 2>/dev/null; then
    FAILURES+=("${host} -> ${comp}: served an nginx default-backend, not the app")
    echo "FAIL ${host} (${comp}) default-backend" >&2
    rm -f "${body_file}" "${hdr_file}"; continue
  fi

  # Marker identity (if the app exposes one) — must be unique per host, EXCEPT
  # when the contract intentionally routes two hosts to the same component
  # (aivolearning.com and app.aivolearning.com are both web-learner: the apex
  # carries the public marketing surface of the same app).
  marker="$(jq -r '.marker // empty' "${body_file}" 2>/dev/null || true)"
  if [ -n "${marker}" ]; then
    for h in "${!MARKERS[@]}"; do
      if [ "${MARKERS[$h]}" = "${marker}" ]; then
        other_comp="$(jq -r --arg h "${h}" '.hostRouting[$h]' "${COMPONENTS_JSON}")"
        if [ "${other_comp}" = "${comp}" ]; then
          echo "  ${host} intentionally shares component ${comp} with ${h}"
        else
          FAILURES+=("${host} and ${h} serve the SAME marker '${marker}' (host routing collision)")
          echo "FAIL ${host} shares marker with ${h}" >&2
        fi
      fi
    done
    MARKERS["${host}"]="${marker}"
  fi

  # Production: HSTS must be present.
  if [ "${ENVIRONMENT}" = "production" ]; then
    if grep -qiE '^strict-transport-security:' "${hdr_file}"; then
      echo "  HSTS present on ${host}"
    else
      FAILURES+=("${host} -> ${comp}: missing Strict-Transport-Security header (required on prod)")
      echo "FAIL ${host} no HSTS" >&2
    fi
  fi

  echo "PASS ${host} -> ${comp} [200]${marker:+ marker=${marker}}$([ "${gated}" = "1" ] && printf ' (through Cloudflare Access with the service token)')"
  PASSED+=("${host}")
  rm -f "${body_file}" "${hdr_file}"
done

# --- canonical-host redirects: www (and friends) must 301/308 to the target --
# Path and query must be preserved so indexed deep links consolidate onto the
# canonical host instead of 404ing.
if jq -e '.hostRedirects' "${COMPONENTS_JSON}" >/dev/null 2>&1; then
  mapfile -t REDIRECT_HOSTS < <(jq -r '.hostRedirects | keys[] | select(. != "_comment")' "${COMPONENTS_JSON}")
  for host in "${REDIRECT_HOSTS[@]}"; do
    target="$(jq -r --arg h "${host}" '.hostRedirects[$h]' "${COMPONENTS_JSON}")"
    mapfile -t resolve_args < <(curl_for "${host}")
    for probe in "/" "/pricing?x=1"; do
      hdr_file="$(mktemp)"
      code="$(curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" \
        -D "${hdr_file}" -o /dev/null -w '%{http_code}' "https://${host}${probe}" || echo 000)"
      location="$(header_value location "${hdr_file}")"
      rm -f "${hdr_file}"
      case "${code}" in
        301|308)
          want_prefix="${target}"
          probe_path="${probe%%\?*}"
          if [ "${probe_path}" != "/" ] && [[ "${location}" != "${want_prefix}${probe_path}"* ]]; then
            FAILURES+=("redirect host ${host}${probe}: Location '${location}' does not preserve the path onto ${want_prefix}")
            echo "FAIL redirect ${host}${probe} -> ${location} (path not preserved)" >&2
          elif [[ "${location}" != "${want_prefix}"* ]]; then
            FAILURES+=("redirect host ${host}${probe}: Location '${location}' does not point at ${want_prefix}")
            echo "FAIL redirect ${host}${probe} -> ${location}" >&2
          else
            echo "PASS redirect ${host}${probe} -> ${location} [${code}]"
          fi
          ;;
        *)
          FAILURES+=("redirect host ${host}${probe}: expected permanent redirect (301/308) to ${target}, got ${code}")
          echo "FAIL redirect ${host}${probe} [${code}]" >&2
          ;;
      esac
    done
  done
fi

# --- canonical-host PATH redirects: auth/persona entry paths ------------------
# The apex serves marketing content, but its auth/persona entry paths must 308
# onto the canonical app host so Clerk session state lives on exactly ONE
# origin. Each listed path must answer the declared permanent status with
# Location = <target><path> — host swapped, path preserved.
if jq -e '.hostPathRedirects' "${COMPONENTS_JSON}" >/dev/null 2>&1; then
  mapfile -t PATH_REDIRECT_HOSTS < <(jq -r '.hostPathRedirects | keys[] | select(. != "_comment")' "${COMPONENTS_JSON}")
  for host in "${PATH_REDIRECT_HOSTS[@]}"; do
    target="$(jq -r --arg h "${host}" '.hostPathRedirects[$h].target' "${COMPONENTS_JSON}")"
    want_status="$(jq -r --arg h "${host}" '.hostPathRedirects[$h].status // 308' "${COMPONENTS_JSON}")"
    target_host="${target#https://}"; target_host="${target_host%%/*}"
    mapfile -t resolve_args < <(curl_for "${host}")

    while IFS= read -r probe_path; do
      hdr_file="$(mktemp)"
      code="$(curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" \
        -D "${hdr_file}" -o /dev/null -w '%{http_code}' "https://${host}${probe_path}" || echo 000)"
      location="$(header_value location "${hdr_file}")"
      rm -f "${hdr_file}"
      if [ "${code}" != "${want_status}" ]; then
        FAILURES+=("path redirect ${host}${probe_path}: expected ${want_status} to ${target}${probe_path}, got ${code}")
        echo "FAIL path-redirect ${host}${probe_path} [${code}]" >&2
      elif [[ "${location}" != "${target}${probe_path}" && "${location}" != "${target}${probe_path}?"* ]]; then
        FAILURES+=("path redirect ${host}${probe_path}: Location '${location}' is not ${target}${probe_path} (Location host must be ${target_host} and the path preserved)")
        echo "FAIL path-redirect ${host}${probe_path} -> ${location}" >&2
      else
        echo "PASS path-redirect ${host}${probe_path} -> ${location} [${code}]"
      fi
    done < <(jq -r --arg h "${host}" '.hostPathRedirects[$h].paths[]' "${COMPONENTS_JSON}")

    # Query allowlist on the /signin hop: attribution params (plan) MUST
    # survive onto the canonical host; PII params (email) MUST be stripped.
    if jq -e --arg h "${host}" '.hostPathRedirects[$h].paths | index("/signin")' "${COMPONENTS_JSON}" >/dev/null 2>&1; then
      hdr_file="$(mktemp)"
      code="$(curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" \
        -D "${hdr_file}" -o /dev/null -w '%{http_code}' "https://${host}/signin?plan=pro&email=x@y.z" || echo 000)"
      location="$(header_value location "${hdr_file}")"
      rm -f "${hdr_file}"
      if [ "${code}" != "${want_status}" ]; then
        FAILURES+=("query allowlist ${host}/signin: expected ${want_status}, got ${code}")
        echo "FAIL query-allowlist ${host}/signin [${code}]" >&2
      else
        allowlist_ok=1
        if [[ "${location}" != *"plan=pro"* ]]; then
          FAILURES+=("query allowlist ${host}/signin: Location '${location}' dropped plan=pro — allowlisted params must survive the hop")
          echo "FAIL query-allowlist ${host}/signin dropped plan=pro" >&2
          allowlist_ok=0
        fi
        if [[ "${location}" == *"email="* ]]; then
          FAILURES+=("query allowlist ${host}/signin: Location '${location}' still carries the email param — PII must be stripped by the allowlist")
          echo "FAIL query-allowlist ${host}/signin leaked email param" >&2
          allowlist_ok=0
        fi
        [ "${allowlist_ok}" = "1" ] && echo "PASS query-allowlist ${host}/signin (plan kept, email stripped) [${code}]"
      fi
    fi
  done
fi

# --- session-exchange isolation ------------------------------------------------
# The Clerk session-exchange endpoint must never answer on a non-canonical
# host. The www edge redirect is a GET-shaped canonicalizer; a POST to the
# exchange path there must fall through to a 404 — never a 2xx (a second live
# exchange surface) and never a 3xx (bouncing credential-bearing POSTs across
# hosts).
SESSION_EXCHANGE_HOST="www.aivolearning.com"
SESSION_EXCHANGE_PATH="/api/auth/clerk/session"
mapfile -t resolve_args < <(curl_for "${SESSION_EXCHANGE_HOST}")
code="$(curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" \
  -X POST -o /dev/null -w '%{http_code}' "https://${SESSION_EXCHANGE_HOST}${SESSION_EXCHANGE_PATH}" || echo 000)"
if [ "${code}" = "404" ]; then
  echo "PASS session-exchange isolation: POST ${SESSION_EXCHANGE_HOST}${SESSION_EXCHANGE_PATH} [404]"
else
  FAILURES+=("session-exchange isolation: POST https://${SESSION_EXCHANGE_HOST}${SESSION_EXCHANGE_PATH} returned ${code} (want 404 — the exchange endpoint must only answer on the canonical app host)")
  echo "FAIL session-exchange isolation POST ${SESSION_EXCHANGE_HOST}${SESSION_EXCHANGE_PATH} [${code}]" >&2
fi

# --- routing gaps: these hosts must NOT be live with a backing app -----------
if jq -e '.hostRoutingGaps' "${COMPONENTS_JSON}" >/dev/null 2>&1; then
  mapfile -t GAP_HOSTS < <(jq -r '.hostRoutingGaps | keys[] | select(. != "_comment")' "${COMPONENTS_JSON}")
  for host in "${GAP_HOSTS[@]}"; do
    mapfile -t resolve_args < <(curl_for "${host}")
    url="https://${host}/"
    code="$(curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" -o /dev/null -w '%{http_code}' "${url}" || echo 000)"
    # A 200 from a gap host means a real app is answering for a route we don't
    # deploy in this repo — a deployment-integrity failure. Anything that is NOT
    # a live app (404/503/connection refused/000) is the expected, safe state.
    if [ "${code}" = "200" ]; then
      FAILURES+=("gap host ${host} answered 200 — it is advertised live but has NO backing deployment in this repo")
      echo "FAIL gap ${host} is live [200]" >&2
    else
      echo "OK   gap ${host} not live [${code}]"
    fi
  done
fi

# --- externally-served hosts: the *.aivolearning.com marketing wildcard --------
# Served by an EXTERNAL marketing origin, NOT by this repo's ingress, so a 200 is
# EXPECTED and is not a gap — we do not fail on the status code. We DO fail if one
# of THIS repo's apps is answering, identified by its /api/health ".marker": that
# would mean a repo ingress/app wrongly claimed a marketing host. Marketing 404s
# /api/health, so the marker is empty and no failure is raised.
if jq -e '.hostRoutingExternal' "${COMPONENTS_JSON}" >/dev/null 2>&1; then
  mapfile -t EXT_HOSTS < <(jq -r '.hostRoutingExternal | keys[] | select(. != "_comment")' "${COMPONENTS_JSON}")
  for host in "${EXT_HOSTS[@]}"; do
    mapfile -t resolve_args < <(curl_for "${host}")
    root_code="$(curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" -o /dev/null -w '%{http_code}' "https://${host}/" || echo 000)"
    hb="$(mktemp)"
    curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" -o "${hb}" "https://${host}/api/health" >/dev/null 2>&1 || true
    ext_marker="$(jq -r '.marker // empty' "${hb}" 2>/dev/null || true)"
    rm -f "${hb}"
    if [ -n "${ext_marker}" ]; then
      for h in "${!MARKERS[@]}"; do
        if [ "${MARKERS[$h]}" = "${ext_marker}" ]; then
          FAILURES+=("external host ${host} is serving THIS repo's app (marker '${ext_marker}', also live on ${h}) — a repo ingress/app has wrongly claimed a marketing host")
          echo "FAIL external ${host} serves repo marker ${ext_marker}" >&2
        fi
      done
    fi
    echo "OK   external ${host} [root ${root_code}] (marketing wildcard; not deployed by this repo)"
  done
fi

# --- app-links association files (store-submission contract) ------------------
# Both store fetchers (Apple's CDN, Google's Digital Asset Links verifier)
# require a direct 200 with content-type application/json and NO redirects.
# Everything asserted below is a release blocker for store submission.
STORE_CONTRACT_SRC="${STORE_CONTRACT_SRC:-${REPO_ROOT}/packages/mobile-store-contract/src/index.ts}"
WEB_APP_LINKS_SRC="${WEB_APP_LINKS_SRC:-${REPO_ROOT}/apps/web/src/app/.well-known/app-links.ts}"

# Parse an `export const NAME = "value"` literal out of a TS source file so the
# expected identities come from the canonical registry, not fresh literals.
ts_const() { # <const-name> <file> -> echoes the string literal (empty if absent)
  sed -n -E "s/^export const $1 = \"([^\"]+)\".*/\1/p" "$2" | head -n 1
}

[ -f "${STORE_CONTRACT_SRC}" ] || die "store contract source not found: ${STORE_CONTRACT_SRC}"
[ -f "${WEB_APP_LINKS_SRC}" ] || die "web app-links source not found: ${WEB_APP_LINKS_SRC}"

AL_IOS_BUNDLE_ID="$(ts_const IOS_BUNDLE_IDENTIFIER "${STORE_CONTRACT_SRC}")"
AL_ANDROID_PACKAGE="$(ts_const ANDROID_PACKAGE_NAME "${STORE_CONTRACT_SRC}")"
AL_HOST="$(ts_const APP_LINKS_HOST "${STORE_CONTRACT_SRC}")"
AL_TEAM_PLACEHOLDER="$(ts_const APPLE_TEAM_ID_PLACEHOLDER "${WEB_APP_LINKS_SRC}")"
[ -n "${AL_IOS_BUNDLE_ID}" ]   || die "could not parse IOS_BUNDLE_IDENTIFIER from ${STORE_CONTRACT_SRC}"
[ -n "${AL_ANDROID_PACKAGE}" ] || die "could not parse ANDROID_PACKAGE_NAME from ${STORE_CONTRACT_SRC}"
[ -n "${AL_HOST}" ]            || die "could not parse APP_LINKS_HOST from ${STORE_CONTRACT_SRC}"
[ -n "${AL_TEAM_PLACEHOLDER}" ] || die "could not parse APPLE_TEAM_ID_PLACEHOLDER from ${WEB_APP_LINKS_SRC}"

AL_BASE="${APP_LINKS_BASE_URL:-https://${AL_HOST}}"
AL_BASE="${AL_BASE%/}"
# --resolve-to only applies when we probe the real contract host over TLS.
AL_RESOLVE_ARGS=()
if [ -z "${APP_LINKS_BASE_URL:-}" ]; then
  mapfile -t AL_RESOLVE_ARGS < <(curl_for "${AL_HOST}")
fi

echo
echo "=== app-links association files (${AL_BASE}) ==="
echo "  expecting appID *.${AL_IOS_BUNDLE_ID}, package ${AL_ANDROID_PACKAGE} (from mobile-store-contract)"

# Shared fetch + transport checks. Never follows redirects (no -L): a 3xx IS
# the failure — Apple/Google fetchers refuse redirects. Returns 0 when the
# body is usable JSON, 1 when a transport-level failure was already recorded.
al_fetch() { # <path> <label> <body-out>
  local path="$1" label="$2" body_file="$3"
  local hdr_file code url ctype
  url="${AL_BASE}${path}"
  hdr_file="$(mktemp)"
  code="$(curl -sS --max-time "${TIMEOUT}" "${AL_RESOLVE_ARGS[@]}" \
    -D "${hdr_file}" -o "${body_file}" -w '%{http_code}' "${url}" || echo 000)"
  case "${code}" in
    3??)
      FAILURES+=("app-links ${label}: ${url} redirected (${code}) — Apple/Google fetchers refuse redirects; must be a direct 200")
      echo "FAIL app-links ${label} redirect [${code}]" >&2
      rm -f "${hdr_file}"; return 1 ;;
    200) : ;;
    *)
      FAILURES+=("app-links ${label}: ${url} returned ${code} (want a direct 200)")
      echo "FAIL app-links ${label} [${code}]" >&2
      rm -f "${hdr_file}"; return 1 ;;
  esac
  # Exact MIME contract: content-type must be application/json (parameters ok).
  ctype="$(header_value content-type "${hdr_file}")"
  rm -f "${hdr_file}"
  case "${ctype}" in
    application/json|application/json\;*|application/json\ *) : ;;
    *)
      FAILURES+=("app-links ${label}: ${url} served content-type '${ctype:-<none>}' (want application/json)")
      echo "FAIL app-links ${label} content-type '${ctype:-<none>}'" >&2
      return 1 ;;
  esac
  if ! jq -e . "${body_file}" >/dev/null 2>&1; then
    FAILURES+=("app-links ${label}: ${url} body is not valid JSON")
    echo "FAIL app-links ${label} invalid JSON" >&2
    return 1
  fi
  return 0
}

# 1) AASA — appIDs must be real (no placeholder) and Apple-facing (iOS bundle id).
aasa_body="$(mktemp)"
if al_fetch "/.well-known/apple-app-site-association" "AASA" "${aasa_body}"; then
  mapfile -t AASA_APP_IDS < <(jq -r '[.applinks.details[]?.appIDs[]?] | .[]' "${aasa_body}" 2>/dev/null)
  if [ "${#AASA_APP_IDS[@]}" -eq 0 ]; then
    FAILURES+=("app-links AASA: no applinks.details[].appIDs served — iOS cannot associate the app")
    echo "FAIL app-links AASA no appIDs" >&2
  else
    aasa_ok=1
    for appid in "${AASA_APP_IDS[@]}"; do
      if [[ "${appid}" == *"${AL_TEAM_PLACEHOLDER}"* ]]; then
        FAILURES+=("app-links AASA: appID '${appid}' still carries the ${AL_TEAM_PLACEHOLDER} placeholder — NEXT_PUBLIC_APPLE_TEAM_ID is not provisioned (release blocker)")
        echo "FAIL app-links AASA placeholder team id in '${appid}'" >&2
        aasa_ok=0
      fi
      if [[ "${appid}" != *".${AL_IOS_BUNDLE_ID}" ]]; then
        FAILURES+=("app-links AASA: appID '${appid}' does not end with .${AL_IOS_BUNDLE_ID} (the iOS bundle id from mobile-store-contract)")
        echo "FAIL app-links AASA wrong bundle id in '${appid}'" >&2
        aasa_ok=0
      fi
    done
    [ "${aasa_ok}" = "1" ] && echo "PASS app-links AASA (${#AASA_APP_IDS[@]} appID(s), *.${AL_IOS_BUNDLE_ID})"
  fi
fi
rm -f "${aasa_body}"

# 2) assetlinks.json — android_app statement for the canonical package with a
#    NON-EMPTY signing-fingerprint list and the handle_all_urls relation.
al_body="$(mktemp)"
if al_fetch "/.well-known/assetlinks.json" "assetlinks" "${al_body}"; then
  stmt_count="$(jq -r '[.[] | select(.target.namespace == "android_app")] | length' "${al_body}" 2>/dev/null || echo 0)"
  if [ "${stmt_count}" = "0" ]; then
    FAILURES+=("app-links assetlinks: no android_app statement served")
    echo "FAIL app-links assetlinks no android_app statement" >&2
  else
    assetlinks_ok=1
    while IFS=$'\t' read -r pkg fp_count has_relation; do
      if [ "${pkg}" != "${AL_ANDROID_PACKAGE}" ]; then
        FAILURES+=("app-links assetlinks: package_name '${pkg}' != '${AL_ANDROID_PACKAGE}' (mobile-store-contract ANDROID_PACKAGE_NAME)")
        echo "FAIL app-links assetlinks wrong package '${pkg}'" >&2
        assetlinks_ok=0
      fi
      if [ "${fp_count}" = "0" ]; then
        FAILURES+=("app-links assetlinks: sha256_cert_fingerprints is EMPTY — ANDROID_SIGNING_FINGERPRINTS is not provisioned; autoVerify can never succeed (release blocker)")
        echo "FAIL app-links assetlinks empty fingerprint list" >&2
        assetlinks_ok=0
      fi
      if [ "${has_relation}" != "true" ]; then
        FAILURES+=("app-links assetlinks: relation is missing delegate_permission/common.handle_all_urls")
        echo "FAIL app-links assetlinks missing handle_all_urls relation" >&2
        assetlinks_ok=0
      fi
    done < <(jq -r '
      .[] | select(.target.namespace == "android_app")
      | [ .target.package_name,
          (.target.sha256_cert_fingerprints | length),
          (.relation | index("delegate_permission/common.handle_all_urls") != null) ]
      | @tsv' "${al_body}")
    [ "${assetlinks_ok}" = "1" ] && echo "PASS app-links assetlinks (${AL_ANDROID_PACKAGE}, fingerprints present, handle_all_urls)"
  fi
fi
rm -f "${al_body}"

echo
echo "==================== host-routing summary (${ENVIRONMENT}) ===================="
echo "live hosts verified: ${PASSED[*]:-<none>}"
if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo "FAILURES:" >&2
  for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
echo "OK: host routing verified; no ghost routes are live."
