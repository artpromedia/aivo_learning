#!/usr/bin/env bash
# =============================================================================
# secret-preflight.sh
# -----------------------------------------------------------------------------
# Fail-closed preflight that verifies the GitHub secrets/variables required for a
# deploy/migrate target are PRESENT and well-SHAPED before any cluster or DB
# mutation runs. It checks existence + format ONLY — it never prints, logs, or
# transmits a secret value. Output tokens per check:
#
#   FOUND          present and shape looks valid
#   MISSING        required but empty/unset
#   INVALID FORMAT present but fails a basic shape check (e.g. kubeconfig not base64)
#   UNAUTHORIZED   (reserved) connectivity/permission probe failed
#
# The workflow is responsible for mapping GitHub secrets -> env vars (so this
# script sees only opaque strings). See .github/workflows/secret-preflight.yml.
#
# Usage:
#   ENVIRONMENT=staging|production scripts/ci/secret-preflight.sh
#
# Exit code: 0 only if every REQUIRED check is FOUND. Non-zero otherwise.
# =============================================================================
set -uo pipefail

ENVIRONMENT="${ENVIRONMENT:-staging}"
FAIL=0

say() { printf '%-15s %s\n' "$1" "$2"; }

# present_nonempty NAME REQUIRED
# Reads the value from the environment by NAME without ever echoing it.
check_present() {
  local name="$1" required="$2"
  local value="${!name-}"
  if [ -z "${value}" ]; then
    if [ "${required}" = "required" ]; then
      say "MISSING" "${name}"; FAIL=1
    else
      say "opt-absent" "${name}"
    fi
    return
  fi
  say "FOUND" "${name}"
}

# check_base64 NAME — kubeconfigs are provided base64-encoded.
check_base64() {
  local name="$1"
  local value="${!name-}"
  if [ -z "${value}" ]; then say "MISSING" "${name}"; FAIL=1; return; fi
  if printf '%s' "${value}" | base64 -d >/dev/null 2>&1; then
    say "FOUND" "${name} (base64 ok)"
  else
    say "INVALID FORMAT" "${name} (not base64)"; FAIL=1
  fi
}

# check_prefix NAME EXPECTED_PREFIX — e.g. Stripe key matches the env's mode.
check_prefix() {
  local name="$1" prefix="$2"
  local value="${!name-}"
  if [ -z "${value}" ]; then say "MISSING" "${name}"; FAIL=1; return; fi
  case "${value}" in
    ${prefix}*) say "FOUND" "${name} (${prefix}…)";;
    *) say "INVALID FORMAT" "${name} (expected ${prefix}… for ${ENVIRONMENT})"; FAIL=1;;
  esac
}

echo "== AIVO secret preflight :: environment=${ENVIRONMENT} =="
echo "(existence + format only — no secret values are printed)"
echo

echo "-- Cluster & registry --"
if [ "${ENVIRONMENT}" = "production" ]; then
  check_base64 PRODUCTION_KUBE_CONFIG
  check_present PRODUCTION_DATABASE_URL required
else
  check_base64 STAGING_KUBE_CONFIG
  check_present STAGING_DATABASE_URL required
fi
check_present GHCR_PULL_TOKEN optional   # only if rotating ghcr-pull-secret via CI

echo
echo "-- Cloudflare / Terraform (infra apply) --"
check_present CLOUDFLARE_API_TOKEN required
check_present CLOUDFLARE_ACCOUNT_ID required
check_present TF_API_TOKEN optional

echo
echo "-- Provider keys (staging must be TEST mode) --"
if [ "${ENVIRONMENT}" = "production" ]; then
  check_prefix STRIPE_SECRET_KEY "sk_live_"
else
  check_prefix STRIPE_SECRET_KEY "sk_test_"
fi
check_present ANTHROPIC_API_KEY optional
check_present POSTMARK_API_TOKEN optional

echo
echo "-- Mobile (only when releasing) --"
check_present EXPO_TOKEN optional

echo
if [ "${FAIL}" -ne 0 ]; then
  echo "RESULT: FAIL — one or more required secrets are MISSING or INVALID for ${ENVIRONMENT}."
  echo "Provision them in the matching GitHub Environment (${ENVIRONMENT}) before deploying."
  exit 1
fi
echo "RESULT: PASS — required secrets present and well-formed for ${ENVIRONMENT}."
