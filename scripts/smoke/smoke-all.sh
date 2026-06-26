#!/usr/bin/env bash
# =============================================================================
# smoke-all.sh
# -----------------------------------------------------------------------------
# Post-deploy health smoke test for every deployable AIVO service/webapp listed
# in ci/components.json. The shallow health-endpoint check is REQUIRED (fail
# closed): every probed component must return HTTP 200. Deep dependency checks
# (DB / Redis / event-bus / object-store / email-sink / billing-read /
# auth-read) are ADVISORY: they are parsed from the aggregated /health|/readyz
# payload and logged, but do not by themselves fail the run.
#
# Usage (pick one target mode):
#   A) explicit base URL (same host serves all probed paths):
#        smoke-all.sh --base-url https://app.aivolearning.com
#   B) in-cluster (derive ClusterIP service DNS per component):
#        smoke-all.sh --manifest release/release-manifest.json --env staging
#
#   [--components a,b]   only probe these components
#   [--timeout 10]       per-request curl timeout (seconds)
#
# In-cluster mode probes http://<k8sDeployment>.<namespace>.svc.cluster.local:<port><health>.
# Requires: curl, jq. (In-cluster mode is meant to run from a pod / job in-cluster.)
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
COMPONENTS_JSON="${COMPONENTS_JSON:-${REPO_ROOT}/ci/components.json}"

BASE_URL=""
MANIFEST=""
ENVIRONMENT=""
COMPONENTS=""
TIMEOUT="${SMOKE_TIMEOUT:-10}"

usage() {
  cat >&2 <<'EOF'
Usage:
  smoke-all.sh --base-url <url> [--components a,b] [--timeout N]
  smoke-all.sh --manifest <path> --env <staging|production> [--components a,b] [--timeout N]
EOF
}
die() { echo "ERROR: $*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --base-url)   BASE_URL="${2:-}"; shift 2 ;;
    --manifest)   MANIFEST="${2:-}"; shift 2 ;;
    --env)        ENVIRONMENT="${2:-}"; shift 2 ;;
    --components) COMPONENTS="${2:-}"; shift 2 ;;
    --timeout)    TIMEOUT="${2:-}"; shift 2 ;;
    -h|--help)    usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

command -v jq >/dev/null 2>&1 || die "jq is required"
command -v curl >/dev/null 2>&1 || die "curl is required"
[ -f "${COMPONENTS_JSON}" ] || die "components.json not found: ${COMPONENTS_JSON}"

NAMESPACE=""
if [ -z "${BASE_URL}" ]; then
  [ -n "${MANIFEST}" ] || { usage; die "provide --base-url OR (--manifest + --env)"; }
  [ -f "${MANIFEST}" ] || die "manifest not found: ${MANIFEST}"
  case "${ENVIRONMENT}" in
    staging|production) : ;;
    *) usage; die "--env must be staging or production for in-cluster mode" ;;
  esac
  NAMESPACE="$(jq -r --arg e "${ENVIRONMENT}" '.environments[$e].namespace // empty' "${COMPONENTS_JSON}")"
  [ -n "${NAMESPACE}" ] || die "no namespace for env ${ENVIRONMENT}"
fi

# Requested-component filter.
declare -A WANT=()
if [ -n "${COMPONENTS}" ]; then
  IFS=',' read -r -a arr <<< "${COMPONENTS}"
  for c in "${arr[@]}"; do c="$(echo "${c}" | tr -d '[:space:]')"; [ -n "${c}" ] && WANT["${c}"]=1; done
fi

# Limit to components present in the manifest, if given.
declare -A IN_MANIFEST=()
if [ -n "${MANIFEST}" ]; then
  while IFS= read -r n; do IN_MANIFEST["${n}"]=1; done < <(jq -r '.images | keys[]' "${MANIFEST}")
fi

# Deployable components with a health endpoint.
mapfile -t CANDIDATES < <(jq -r '
  .components[]
  | select(.kind=="node-service" or .kind=="python-service" or .kind=="webapp")
  | select(.health != null)
  | .name' "${COMPONENTS_JSON}")

REQUIRED_FAIL=()
PASSED=()
ADVISORY=()

for name in "${CANDIDATES[@]}"; do
  [ -n "${COMPONENTS}" ] && [ -z "${WANT[${name}]:-}" ] && continue
  [ -n "${MANIFEST}" ] && [ -z "${IN_MANIFEST[${name}]:-}" ] && continue

  health="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.health' "${COMPONENTS_JSON}")"
  port="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.port' "${COMPONENTS_JSON}")"
  k8s="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.k8sDeployment // empty' "${COMPONENTS_JSON}")"

  if [ -n "${BASE_URL}" ]; then
    url="${BASE_URL%/}${health}"
  else
    [ -n "${k8s}" ] || { REQUIRED_FAIL+=("${name}: no k8sDeployment for in-cluster URL"); continue; }
    url="http://${k8s}.${NAMESPACE}.svc.cluster.local:${port}${health}"
  fi

  # REQUIRED: shallow health must return 200. Capture body for advisory parse.
  body_file="$(mktemp)"
  code="$(curl -sS --max-time "${TIMEOUT}" -o "${body_file}" -w '%{http_code}' "${url}" || echo 000)"
  if [ "${code}" = "200" ]; then
    PASSED+=("${name}")
    echo "PASS ${name} -> ${url} [200]"
  else
    REQUIRED_FAIL+=("${name}: ${url} returned ${code} (want 200)")
    echo "FAIL ${name} -> ${url} [${code}]" >&2
  fi

  # ADVISORY (best-effort): inspect aggregated dependency checks in the payload.
  # We do NOT fail the run on these; they are logged for operator visibility.
  for dep in database db postgres redis cache event-bus eventBus events object-store objectStore s3 email email-sink billing auth; do
    dep_status="$(jq -r --arg d "${dep}" '
      (.checks[$d].status? // .dependencies[$d].status? // .details[$d].status? // empty)' \
      "${body_file}" 2>/dev/null || true)"
    if [ -n "${dep_status}" ]; then
      echo "  advisory: ${name}.${dep} = ${dep_status}"
      ADVISORY+=("${name}.${dep}=${dep_status}")
    fi
  done
  rm -f "${body_file}"
done

echo
echo "==================== smoke-all summary ===================="
echo "health passed: ${PASSED[*]:-<none>}"
[ "${#ADVISORY[@]}" -gt 0 ] && echo "advisory dependency checks logged: ${#ADVISORY[@]}"
if [ "${#REQUIRED_FAIL[@]}" -gt 0 ]; then
  echo "REQUIRED health failures:" >&2
  for f in "${REQUIRED_FAIL[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
if [ "${#PASSED[@]}" -eq 0 ]; then
  die "no components were probed (check --components / --manifest filters)"
fi
echo "OK: all required health checks passed."
