#!/usr/bin/env bash
# =============================================================================
# secret-preflight.sh
# -----------------------------------------------------------------------------
# Fail-closed preflight gate for a deploy target. Two scopes:
#
#   deploy (default for deploy workflows): pipeline credentials consumed by
#      GitHub Actions itself. Runtime credentials stay cluster-side and are
#      validated by the in-cluster deployment preflight.
#
#   full: EVERY runtime credential row of the matrix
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
# The deploy scope deliberately does not require copies of cluster runtime
# secrets in GitHub. The full scope audits every required row AT ITS
# PROVISIONING HOME: rows the matrix assigns to GitHub hard-fail when absent
# (and are live-probed when present); non-secret helm config is verified
# against the committed values-<env>.yaml; Vault/ESO/terraform rows report
# `cluster-managed` — their authoritative checks are vault-seed-paths.sh
# --check and the in-cluster smoke/deep-health gates on every deploy. Set
# AIVO_PREFLIGHT_REQUIRE_MIRROR=1 for the strict audit that expects the whole
# runtime credential set mirrored into GitHub Environment secrets.
#
# Escape hatch: AIVO_PREFLIGHT_SKIP_LIVE=1 is honored ONLY when
# ENVIRONMENT=development. staging/production runs ignore it (hard-fail
# semantics preserved).
#
# Usage:
#   ENVIRONMENT=staging|production|development \
#   PREFLIGHT_SCOPE=deploy|full scripts/ci/secret-preflight.sh
#
# Exit code: 0 only if every layer passes. Non-zero otherwise.
# =============================================================================
set -uo pipefail

ENVIRONMENT="${ENVIRONMENT:-staging}"
PREFLIGHT_SCOPE="${PREFLIGHT_SCOPE:-deploy}"
MATRIX_PATH="${MATRIX_PATH:-docs/devops/environment-credential-matrix.json}"
FAIL=0

# Single source of truth for kubeconfig validation: the same helper the deploy
# workflows execute (scripts/ci/write-kubeconfig.sh). Preflight and runtime can
# never disagree about what a valid kubeconfig secret is.
# shellcheck source=scripts/ci/write-kubeconfig.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/write-kubeconfig.sh"

say() { printf '%-15s %s\n' "$1" "$2"; }

check_present() {
  local name="$1"
  local value="${!name-}"
  if [ -n "${value}" ]; then
    say "FOUND" "${name}"
  else
    say "MISSING" "${name} (deploy prerequisite for ${ENVIRONMENT})"
    FAIL=1
  fi
}

# check_kubeconfig NAME — kubeconfigs may be raw YAML or base64-encoded.
# Validated with the exact same materializer the deploy path runs. Never echoes.
check_kubeconfig() {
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
  local tmpdir tmp
  tmpdir="$(umask 077 && mktemp -d)"
  tmp="${tmpdir}/kubeconfig"
  if materialize_kubeconfig_value "${value}" "${tmp}"; then
    say "FOUND" "${name} (kubeconfig ok)"
  else
    say "INVALID FORMAT" "${name} (not kubeconfig yaml/base64)"
    FAIL=1
  fi
  cleanup_sensitive_dir "${tmpdir}"
}

echo "== AIVO secret preflight :: environment=${ENVIRONMENT} =="
echo "scope=${PREFLIGHT_SCOPE}"
echo "(names + status tokens only — no secret values are printed)"
echo

echo "-- Layer 1: pipeline credentials (cluster access) --"
case "${ENVIRONMENT}" in
  production)
    check_kubeconfig PRODUCTION_KUBE_CONFIG required
    check_kubeconfig STAGING_KUBE_CONFIG optional
    ;;
  staging)
    check_kubeconfig STAGING_KUBE_CONFIG required
    check_kubeconfig PRODUCTION_KUBE_CONFIG optional
    ;;
  development)
    say "skipped" "kubeconfig checks (development target)"
    ;;
  *)
    say "INVALID" "ENVIRONMENT=${ENVIRONMENT} (expected development|staging|production)"
    FAIL=1
    ;;
esac

if [ "${PREFLIGHT_SCOPE}" = "deploy" ]; then
  check_present GHCR_PAT
elif [ "${PREFLIGHT_SCOPE}" != "full" ]; then
  say "INVALID" "PREFLIGHT_SCOPE=${PREFLIGHT_SCOPE} (expected deploy|full)"
  FAIL=1
fi

echo
echo "-- Layer 2: matrix-required runtime credentials (semantic + LIVE) --"
if [ "${PREFLIGHT_SCOPE}" = "deploy" ]; then
  say "cluster-owned" "runtime credential audit (validated in cluster, not copied into GitHub)"
elif [ "${PREFLIGHT_SCOPE}" = "full" ]; then
  if ! command -v node >/dev/null 2>&1; then
    say "MISSING" "node runtime — cannot run semantic+live preflight (fail closed)"
    FAIL=1
  elif [ ! -f "${MATRIX_PATH}" ]; then
    # Fail closed: without the matrix we cannot enumerate what is required,
    # and "couldn't check" must never read as "checked and passed".
    say "MISSING" "credential matrix (${MATRIX_PATH})"
    FAIL=1
  elif ! node scripts/ci/secret-preflight-live.mjs --env "${ENVIRONMENT}" --matrix "${MATRIX_PATH}"; then
    FAIL=1
  fi
else
  say "skipped" "runtime audit because the preflight scope is invalid"
fi

echo
if [ "${FAIL}" -ne 0 ]; then
  if [ "${PREFLIGHT_SCOPE}" = "full" ]; then
    echo "RESULT: FAIL — one or more required credentials are MISSING, INVALID, or failed their live probe for ${ENVIRONMENT}."
    echo "Provision them (Vault via scripts/ops/vault-seed-paths.sh + terraform, GitHub Environment for pipeline secrets),"
    echo "then re-validate with: node scripts/ops/validate-credential.mjs --env ${ENVIRONMENT} --all"
  else
    echo "RESULT: FAIL — deploy pipeline prerequisites are missing, malformed, or the scope is invalid for ${ENVIRONMENT}."
    echo "Provision the named GitHub Environment secrets, then rerun the deploy preflight."
  fi
  exit 1
fi
if [ "${PREFLIGHT_SCOPE}" = "full" ]; then
  echo "RESULT: PASS — required credentials present, well-formed and live-verified for ${ENVIRONMENT}."
else
  echo "RESULT: PASS — deploy pipeline prerequisites are present for ${ENVIRONMENT}."
fi
