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
# Checks come from two sources:
#   1. The credential matrix (docs/devops/environment-credential-matrix.json):
#      every GitHub-provisioned credential marked required for the target
#      environment is checked for existence against the key inventories the
#      workflow passes in (GITHUB_SECRETS_JSON / GITHUB_VARS_JSON — only key
#      NAMES are inspected, values are never read beyond emptiness).
#   2. The semantic shape rules below (kubeconfig base64, Stripe key mode
#      prefix, …), which need the mapped values themselves.
#
# Usage:
#   ENVIRONMENT=staging|production scripts/ci/secret-preflight.sh
#
# Exit code: 0 only if every REQUIRED check is FOUND. Non-zero otherwise.
# =============================================================================
set -uo pipefail

ENVIRONMENT="${ENVIRONMENT:-staging}"
MATRIX_PATH="${MATRIX_PATH:-docs/devops/environment-credential-matrix.json}"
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

# is_provisioned NAME — true when the key exists in the workflow-supplied
# secrets/vars inventories (toJSON(secrets)/toJSON(vars)) or a non-empty
# same-named env var is set (local/manual runs). Never prints a value.
is_provisioned() {
  local name="$1"
  if [ -n "${GITHUB_SECRETS_JSON-}" ] &&
    printf '%s' "${GITHUB_SECRETS_JSON}" | jq -e --arg k "${name}" 'has($k)' >/dev/null 2>&1; then
    return 0
  fi
  if [ -n "${GITHUB_VARS_JSON-}" ] &&
    printf '%s' "${GITHUB_VARS_JSON}" | jq -e --arg k "${name}" 'has($k)' >/dev/null 2>&1; then
    return 0
  fi
  [ -n "${!name-}" ]
}

echo "== AIVO secret preflight :: environment=${ENVIRONMENT} =="
echo "(existence + format only — no secret values are printed)"
echo

echo "-- Matrix-declared GitHub credentials (${MATRIX_PATH}) --"
# Enumerate every credential the matrix marks as provisioned via GitHub
# (githubSecretName set), required for this environment, and not optional.
# Bundled names ("A / B (note)") expand the same way check-env.mjs expands
# them. Mobile-release credentials (EXPO_TOKEN et al) bind their own mobile-*
# Environments and are not deploy prerequisites, so they are skipped here (the
# hardcoded section below still reports them as optional).
if [ -f "${MATRIX_PATH}" ] && command -v jq >/dev/null 2>&1; then
  matrix_names="$(jq -r --arg env "${ENVIRONMENT}" '
    .credentials[]
    | select(.githubSecretName != null)
    | select(.status != "optional")
    | select((.requiredEnvironments // []) | index($env))
    | select(((.githubEnvironment // "") | test("mobile")) | not)
    | .githubSecretName
  ' "${MATRIX_PATH}" |
    sed 's/([^)]*)/ /g' | tr '/,' '\n' | tr -d ' \t' |
    grep -E '^[A-Z][A-Z0-9_]*$' | sort -u)"
  while IFS= read -r name; do
    [ -n "${name}" ] || continue
    case "${name}" in
      GITHUB_TOKEN) continue ;; # provided automatically by Actions
      STAGING_*) [ "${ENVIRONMENT}" = "staging" ] || continue ;;
      PRODUCTION_*) [ "${ENVIRONMENT}" = "production" ] || continue ;;
    esac
    if is_provisioned "${name}"; then
      say "FOUND" "${name}"
    else
      say "MISSING" "${name} (matrix-required for ${ENVIRONMENT})"
      FAIL=1
    fi
  done <<<"${matrix_names}"
else
  # Fail closed: without the matrix (or jq) we cannot enumerate what is
  # required, and "couldn't check" must never read as "checked and passed".
  say "MISSING" "credential matrix (${MATRIX_PATH}) or jq unavailable"
  FAIL=1
fi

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
