#!/usr/bin/env bash
# =============================================================================
# rollback-from-manifest.sh
# -----------------------------------------------------------------------------
# Fail-closed rollback for AIVO components. Two modes:
#
#   1) --to-manifest <previous release-manifest.json>
#        Re-pin the digests from a KNOWN-GOOD previous release. This re-uses the
#        exact same digest-pinned deploy logic as deploy-from-manifest.sh, so
#        the rollback target is itself immutable and verifiable.
#
#   2) (no --to-manifest)
#        kubectl rollout undo deployment/<k8sDeployment> for each requested
#        component (reverts to the previous ReplicaSet).
#
# Either way: every requested component's rollout status is verified, and the
# smoke-all health checks are run afterwards. ANY failure fails the whole run
# (no partial-green). Production requires --env production explicitly and prints
# a banner; actual approval is enforced at the workflow/Environment layer.
#
# Usage:
#   rollback-from-manifest.sh --env <staging|production> [--only a,b]
#                             [--to-manifest <prev-release-manifest.json>]
#
# Requires: jq, kubectl (+ helm/kustomize when --to-manifest is used).
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
COMPONENTS_JSON="${COMPONENTS_JSON:-${REPO_ROOT}/ci/components.json}"
ROLLOUT_TIMEOUT="${ROLLOUT_TIMEOUT:-300s}"

ENVIRONMENT=""
ONLY=""
TO_MANIFEST=""

usage() {
  cat >&2 <<'EOF'
Usage: rollback-from-manifest.sh --env <staging|production> [--only a,b] [--to-manifest <path>]
EOF
}
die() { echo "ERROR: $*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --env)         ENVIRONMENT="${2:-}"; shift 2 ;;
    --only)        ONLY="${2:-}"; shift 2 ;;
    --to-manifest) TO_MANIFEST="${2:-}"; shift 2 ;;
    -h|--help)     usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

case "${ENVIRONMENT}" in
  staging|production) : ;;
  *) usage; die "--env must be staging or production (explicit, required)" ;;
esac
command -v jq >/dev/null 2>&1 || die "jq is required"
command -v kubectl >/dev/null 2>&1 || die "kubectl is required"
[ -f "${COMPONENTS_JSON}" ] || die "components.json not found: ${COMPONENTS_JSON}"

NAMESPACE="$(jq -r --arg e "${ENVIRONMENT}" '.environments[$e].namespace // empty' "${COMPONENTS_JSON}")"
[ -n "${NAMESPACE}" ] || die "no namespace for env ${ENVIRONMENT}"

if [ "${ENVIRONMENT}" = "production" ]; then
  cat >&2 <<'BANNER'
*****************************************************************
*  PRODUCTION ROLLBACK                                          *
*  Approval is enforced at the workflow / GitHub Environment    *
*  layer. This script assumes that gate has already passed.     *
*****************************************************************
BANNER
fi

# --- with --to-manifest: re-pin known-good digests via the deploy primitive --
if [ -n "${TO_MANIFEST}" ]; then
  [ -f "${TO_MANIFEST}" ] || die "to-manifest not found: ${TO_MANIFEST}"
  echo ">>> rolling back ${ENVIRONMENT} by re-pinning digests from ${TO_MANIFEST}"
  deploy_args=(--manifest "${TO_MANIFEST}" --env "${ENVIRONMENT}")
  [ -n "${ONLY}" ] && deploy_args+=(--only "${ONLY}")
  if ! "${SCRIPT_DIR}/../deploy/deploy-from-manifest.sh" "${deploy_args[@]}"; then
    die "rollback redeploy from ${TO_MANIFEST} FAILED"
  fi
else
  # --- without --to-manifest: kubectl rollout undo --------------------------
  # Resolve the set of deployments to undo.
  declare -A WANT=()
  if [ -n "${ONLY}" ]; then
    IFS=',' read -r -a arr <<< "${ONLY}"
    for c in "${arr[@]}"; do c="$(echo "${c}" | tr -d '[:space:]')"; [ -n "${c}" ] && WANT["${c}"]=1; done
  fi

  mapfile -t NAMES < <(jq -r '
    .components[]
    | select(.deploy=="helm" or .deploy=="kustomize-web" or .deploy=="kustomize-overlay")
    | select(.k8sDeployment != null)
    | .name' "${COMPONENTS_JSON}")

  FAILURES=()
  ROLLED=()
  for name in "${NAMES[@]}"; do
    [ -n "${ONLY}" ] && [ -z "${WANT[${name}]:-}" ] && continue
    k8s="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.k8sDeployment' "${COMPONENTS_JSON}")"
    echo ">>> rollout undo deployment/${k8s} (ns=${NAMESPACE})"
    if ! kubectl -n "${NAMESPACE}" rollout undo "deployment/${k8s}"; then
      FAILURES+=("${name}: rollout undo failed")
      continue
    fi
    if ! kubectl -n "${NAMESPACE}" rollout status "deployment/${k8s}" --timeout="${ROLLOUT_TIMEOUT}"; then
      FAILURES+=("${name}: rollout status failed after undo")
      continue
    fi
    ROLLED+=("${name}")
  done

  # Catch --only entries that matched nothing.
  if [ -n "${ONLY}" ]; then
    for c in "${!WANT[@]}"; do
      found=0
      for n in "${NAMES[@]}"; do [ "${n}" = "${c}" ] && found=1 && break; done
      [ "${found}" -eq 0 ] && FAILURES+=("${c}: requested via --only but not a rollback-able component")
    done
  fi

  echo
  echo "rolled back: ${ROLLED[*]:-<none>}"
  if [ "${#FAILURES[@]}" -gt 0 ]; then
    echo "ROLLBACK FAILURES:" >&2
    for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
    die "rollback failed (no partial-green)"
  fi
  [ "${#ROLLED[@]}" -gt 0 ] || die "nothing was rolled back"
fi

# --- post-rollback health gate (required) -----------------------------------
echo ">>> post-rollback smoke (in-cluster health checks)"
smoke_args=(--env "${ENVIRONMENT}")
# Reuse the previous manifest for the in-cluster component set when available,
# otherwise smoke-all derives URLs from components.json directly via --base-url.
if [ -n "${TO_MANIFEST}" ]; then
  smoke_args=(--manifest "${TO_MANIFEST}" --env "${ENVIRONMENT}")
elif [ -n "${SMOKE_BASE_URL:-}" ]; then
  smoke_args=(--base-url "${SMOKE_BASE_URL}")
else
  die "post-rollback smoke needs --to-manifest (in-cluster URLs) or SMOKE_BASE_URL set"
fi
# --only may name component KINDS (node-service | python-service | webapp |
# ops-image) exactly as deploy-from-manifest.sh accepts them (rollback.yml
# re-pins "node-service,python-service"), but smoke-all.sh filters by component
# NAME — expand kinds into the names they select so the smoke probes exactly
# the re-pinned set instead of matching nothing.
if [ -n "${ONLY}" ]; then
  smoke_names=()
  IFS=',' read -r -a only_arr <<< "${ONLY}"
  for c in "${only_arr[@]}"; do
    c="$(echo "${c}" | tr -d '[:space:]')"
    [ -n "${c}" ] || continue
    if jq -e --arg k "${c}" 'any(.components[]; .kind == $k)' "${COMPONENTS_JSON}" >/dev/null; then
      mapfile -t by_kind < <(jq -r --arg k "${c}" '.components[] | select(.kind == $k) | .name' "${COMPONENTS_JSON}")
      smoke_names+=("${by_kind[@]}")
    else
      smoke_names+=("${c}")
    fi
  done
  smoke_args+=(--components "$(IFS=','; echo "${smoke_names[*]}")")
fi

if ! "${SCRIPT_DIR}/../smoke/smoke-all.sh" "${smoke_args[@]}"; then
  die "post-rollback health checks FAILED"
fi

echo "OK: rollback complete and healthy (${ENVIRONMENT})."
