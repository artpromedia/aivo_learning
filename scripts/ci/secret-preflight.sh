#!/usr/bin/env bash
# =============================================================================
# secret-preflight.sh
# -----------------------------------------------------------------------------
# Fail-closed preflight gate for a deploy/migrate target. Two layers:
#
#   1. Pipeline credentials (kubeconfigs) — existence + base64 shape, checked
#      here in bash exactly as before (the deploy jobs consume them directly).
#
#   2. EVERY runtime credential row of the matrix
#      (docs/devops/environment-credential-matrix.json) that is REQUIRED for
#      the target environment — delegated to
#      scripts/ci/secret-preflight-live.mjs, which performs presence +
#      SEMANTIC shape checks AND LIVE probes (authenticate + exercise
#      authorization: Postgres SELECT 1 + migration privilege, Redis
#      AUTH+PING, NATS connect, S3 canary put/delete + SSE-KMS, Stripe
#      account+mode, Postmark, Twilio, APNs token mint, FCM OAuth mint,
#      Sentry envelope, PagerDuty/Opsgenie, OAuth handshakes, Vault
#      lookup-self, provider models list for agent-eval).
#
# The old DEPLOY_PREREQS narrowing is GONE: a production run fails on ANY
# required production row that is missing, malformed, or fails its live
# probe — the failing ROW IDS are listed. No secret value is ever printed.
#
# The workflow (.github/workflows/secret-preflight.yml) maps the full secret
# set into env by NAME — this script sees only opaque strings.
#
# Escape hatch: AIVO_PREFLIGHT_SKIP_LIVE=1 is honored ONLY when
# ENVIRONMENT=development. staging/production runs ignore it (hard-fail
# semantics preserved).
#
# Usage:
#   ENVIRONMENT=staging|production|development scripts/ci/secret-preflight.sh
#
# Exit code: 0 only if every layer passes. Non-zero otherwise.
# =============================================================================
set -uo pipefail

ENVIRONMENT="${ENVIRONMENT:-staging}"
MATRIX_PATH="${MATRIX_PATH:-docs/devops/environment-credential-matrix.json}"
FAIL=0

say() { printf '%-15s %s\n' "$1" "$2"; }

# check_base64 NAME — kubeconfigs are provided base64-encoded. Never echoes.
check_base64() {
  local name="$1" required="$2"
  local value="${!name-}"
  if [ -z "${value}" ]; then
    if [ "${required}" = "required" ]; then
      say "MISSING" "${name} (deploy prerequisite for ${ENVIRONMENT})"
      FAIL=1
    else
      say "opt-absent" "${name}"
    fi
    return
  fi
  if printf '%s' "${value}" | base64 -d >/dev/null 2>&1; then
    say "FOUND" "${name} (base64 ok)"
  else
    say "INVALID FORMAT" "${name} (not base64)"
    FAIL=1
  fi
}

echo "== AIVO secret preflight :: environment=${ENVIRONMENT} =="
echo "(names + status tokens only — no secret values are printed)"
echo

echo "-- Layer 1: pipeline credentials (cluster access) --"
case "${ENVIRONMENT}" in
  production)
    check_base64 PRODUCTION_KUBE_CONFIG required
    check_base64 STAGING_KUBE_CONFIG optional
    ;;
  staging)
    check_base64 STAGING_KUBE_CONFIG required
    check_base64 PRODUCTION_KUBE_CONFIG optional
    ;;
  development)
    say "skipped" "kubeconfig checks (development target)"
    ;;
  *)
    say "INVALID" "ENVIRONMENT=${ENVIRONMENT} (expected development|staging|production)"
    FAIL=1
    ;;
esac

echo
echo "-- Layer 2: matrix-required runtime credentials (semantic + LIVE) --"
if ! command -v node >/dev/null 2>&1; then
  say "MISSING" "node runtime — cannot run semantic+live preflight (fail closed)"
  FAIL=1
elif [ ! -f "${MATRIX_PATH}" ]; then
  # Fail closed: without the matrix we cannot enumerate what is required,
  # and "couldn't check" must never read as "checked and passed".
  say "MISSING" "credential matrix (${MATRIX_PATH})"
  FAIL=1
else
  if ! node scripts/ci/secret-preflight-live.mjs --env "${ENVIRONMENT}" --matrix "${MATRIX_PATH}"; then
    FAIL=1
  fi
fi

echo
if [ "${FAIL}" -ne 0 ]; then
  echo "RESULT: FAIL — one or more required credentials are MISSING, INVALID, or failed their live probe for ${ENVIRONMENT}."
  echo "Provision them (Vault via scripts/ops/vault-seed-paths.sh + terraform, GitHub Environment for pipeline secrets),"
  echo "then re-validate with: node scripts/ops/validate-credential.mjs --env ${ENVIRONMENT} --all"
  exit 1
fi
echo "RESULT: PASS — required credentials present, well-formed and live-verified for ${ENVIRONMENT}."
