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
#
# Identity check: each live host's health endpoint should return 200 and, where
# the app exposes one, a deployment "marker" distinct from other hosts. We treat
# an nginx default-backend / 404 / 503 as "wrong app".
#
# TLS + security headers: for production we assert HSTS
# (Strict-Transport-Security) is present on each live host. Missing HSTS on a
# production host fails the run.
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

  body_file="$(mktemp)"; hdr_file="$(mktemp)"
  code="$(curl -sS --max-time "${TIMEOUT}" "${resolve_args[@]}" \
    -D "${hdr_file}" -o "${body_file}" -w '%{http_code}' "${url}" || echo 000)"

  if [ "${code}" != "200" ]; then
    FAILURES+=("${host} -> ${comp}: ${url} returned ${code} (want 200; possible default-backend/404)")
    echo "FAIL ${host} (${comp}) [${code}]" >&2
    rm -f "${body_file}" "${hdr_file}"; continue
  fi

  # Reject obvious wrong-app responses (nginx default backend).
  if grep -qiE 'default backend - 404|nginx' "${body_file}" 2>/dev/null; then
    FAILURES+=("${host} -> ${comp}: served an nginx default-backend, not the app")
    echo "FAIL ${host} (${comp}) default-backend" >&2
    rm -f "${body_file}" "${hdr_file}"; continue
  fi

  # Marker identity (if the app exposes one) — must be unique per host.
  marker="$(jq -r '.marker // empty' "${body_file}" 2>/dev/null || true)"
  if [ -n "${marker}" ]; then
    for h in "${!MARKERS[@]}"; do
      if [ "${MARKERS[$h]}" = "${marker}" ]; then
        FAILURES+=("${host} and ${h} serve the SAME marker '${marker}' (host routing collision)")
        echo "FAIL ${host} shares marker with ${h}" >&2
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

  echo "PASS ${host} -> ${comp} [200]${marker:+ marker=${marker}}"
  PASSED+=("${host}")
  rm -f "${body_file}" "${hdr_file}"
done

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

echo
echo "==================== host-routing summary (${ENVIRONMENT}) ===================="
echo "live hosts verified: ${PASSED[*]:-<none>}"
if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo "FAILURES:" >&2
  for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
echo "OK: host routing verified; no ghost routes are live."
