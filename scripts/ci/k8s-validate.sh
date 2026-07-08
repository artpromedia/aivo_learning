#!/usr/bin/env bash
# =============================================================================
# k8s-validate.sh
# -----------------------------------------------------------------------------
# Renders every Kubernetes deploy target this pipeline owns and validates the
# output against the Kubernetes schemas with kubeconform. Fail-closed: a render
# or schema error exits non-zero.
#
# Targets (driven by the real deploy paths, mirroring ci/components.json):
#   - kustomize web overlays      infra/k8s/web/overlays/{staging,production}
#   - kustomize platform-admin    infra/k8s/web/platform-admin/overlays/{staging,production}
#   - helm aivo-service chart      rendered with a representative service
#
# Images are pinned to a dummy digest only so the fail-closed chart/overlay will
# render; this script never contacts a cluster.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
cd "${REPO_ROOT}"

DUMMY_DIGEST="sha256:0000000000000000000000000000000000000000000000000000000000000000"
PREFIX="ghcr.io/artpromedia"
FAILURES=()

need() { command -v "$1" >/dev/null 2>&1 || { echo "ERROR: required tool '$1' not installed" >&2; exit 1; }; }
need kustomize
need kubeconform
need helm

kc() { kubeconform -strict -ignore-missing-schemas -summary; }

# Render a kustomize overlay with its image placeholders pinned, then validate.
# Restores the kustomization file so the working tree is never mutated.
validate_kustomize() { # overlay-dir  name=img[,name=img...]
  local overlay="$1" images="$2" kfile="" backup ok=1
  for cand in kustomization.yaml kustomization.yml Kustomization; do
    [ -f "${overlay}/${cand}" ] && kfile="${overlay}/${cand}" && break
  done
  [ -n "${kfile}" ] || { FAILURES+=("${overlay}: no kustomization file"); return 1; }
  backup="$(mktemp)"; cp "${kfile}" "${backup}"
  (
    cd "${overlay}"
    IFS=',' read -ra pairs <<< "${images}"
    for p in "${pairs[@]}"; do kustomize edit set image "${p}"; done
    kustomize build .
  ) > "${overlay}.rendered.yaml" 2>/dev/null || ok=0
  cp "${backup}" "${kfile}"; rm -f "${backup}"
  if [ "${ok}" -ne 1 ]; then FAILURES+=("${overlay}: kustomize build failed"); rm -f "${overlay}.rendered.yaml"; return 1; fi
  if ! kc < "${overlay}.rendered.yaml"; then FAILURES+=("${overlay}: kubeconform failed"); fi
  rm -f "${overlay}.rendered.yaml"
}

echo "### web overlays"
for env in staging production; do
  validate_kustomize "infra/k8s/web/overlays/${env}" \
    "aivo/web-learner=${PREFIX}/aivo-web-learner@${DUMMY_DIGEST},aivo/web-help-center=${PREFIX}/aivo-help-center@${DUMMY_DIGEST}" \
    && echo "  OK web/${env}"
done

echo "### platform-admin overlays"
for env in staging production; do
  validate_kustomize "infra/k8s/web/platform-admin/overlays/${env}" \
    "aivo/web-platform-admin=${PREFIX}/aivo-web-platform-admin@${DUMMY_DIGEST}" \
    && echo "  OK platform-admin/${env}"
done

echo "### helm aivo-service (representative render)"
if helm template identity-svc infra/helm/aivo-service \
  -f infra/helm/aivo-service/values-production.yaml \
  --set serviceName=identity-svc \
  --set "image.repository=${PREFIX}/aivo-identity-svc" \
  --set "image.digest=${DUMMY_DIGEST}" 2>/dev/null | kc; then
  echo "  OK helm/aivo-service"
else
  FAILURES+=("helm aivo-service: render or kubeconform failed")
fi

echo "### external-monitor ConfigMap in sync with its source script"
if node scripts/ci/check-ops-monitor-sync.mjs >/dev/null; then
  echo "  OK ops-alerts-external-monitor"
else
  FAILURES+=("ops-alerts-external-monitor: ConfigMap drifted from scripts/ops-alerts-external-monitor.mjs (run: pnpm ci:ops-monitor-sync)")
fi

echo
if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo "K8S VALIDATION FAILED:" >&2
  for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
echo "k8s-validate: all deploy targets render and pass kubeconform."
