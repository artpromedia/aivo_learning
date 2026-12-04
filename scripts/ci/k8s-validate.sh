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
#   - kustomize model plane       infra/k8s/overlays/model-serving/{staging,production}
#                                 (CC-09: the NetworkPolicy set must be in the rendered set)
#   - helm model gateway          model-serving-svc with values-<env>-model-serving-svc.yaml
#   - semantic NetworkPolicy gate scripts/ci/check-network-policy-render.mjs
#   - ServiceMonitor render test  scripts/ci/__tests__/servicemonitor-render.test.mjs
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
    "aivo/web-learner=${PREFIX}/aivo-web-learner@${DUMMY_DIGEST},aivo/web-help-center=${PREFIX}/aivo-help-center@${DUMMY_DIGEST},aivo/web-shop=${PREFIX}/aivo-shop@${DUMMY_DIGEST}" \
    && echo "  OK web/${env}"
done

echo "### platform-admin overlays"
for env in staging production; do
  validate_kustomize "infra/k8s/web/platform-admin/overlays/${env}" \
    "aivo/web-platform-admin=${PREFIX}/aivo-web-platform-admin@${DUMMY_DIGEST}" \
    && echo "  OK platform-admin/${env}"
done

echo "### model-plane overlays (CC-09: kustomize base + overlays carry the NetworkPolicy set)"
# No image placeholders to pin: the plane manifests are digest-pinned in the base
# (zero digests until a real image exists; the intake gate refuses a tag).
for env in staging production; do
  overlay="infra/k8s/overlays/model-serving/${env}"
  if kustomize build "${overlay}" > "${overlay}.rendered.yaml" 2>/dev/null; then
    if kc < "${overlay}.rendered.yaml"; then
      if grep -q '^kind: NetworkPolicy$' "${overlay}.rendered.yaml"; then
        echo "  OK model-serving/${env}"
      else
        FAILURES+=("${overlay}: rendered set carries no NetworkPolicy (orphaned policy — P1-NETPOLICY-ORPHAN)")
      fi
    else
      FAILURES+=("${overlay}: kubeconform failed")
    fi
  else
    FAILURES+=("${overlay}: kustomize build failed")
  fi
  rm -f "${overlay}.rendered.yaml"
done

echo "### model-plane live conformance job manifest (kubeconform)"
if kc < infra/k8s/model-serving/conformance/netpol-conformance-job.yaml; then
  echo "  OK model-serving/conformance"
else
  FAILURES+=("infra/k8s/model-serving/conformance/netpol-conformance-job.yaml: kubeconform failed")
fi

echo "### legacy overlay guard"
# infra/k8s/overlays/hetzner is an unbuildable relic (its base has no kustomization
# and its patches target Deployments that no longer exist). It must never become a
# deploy path again without being made to render first.
# Only a USE counts (build/apply/edit/overlay_path); comments may mention it.
# grep -q reads the files itself. Piped into a second `grep -q .`, the first
# grep could be cut off at its first hit, and under pipefail this guard would
# then pass.
if grep -rqsE '^[^#]*(kustomize (build|edit)|-k |overlay_path:|kubectl apply).*overlays/hetzner' .github/workflows/; then
  FAILURES+=("a workflow references infra/k8s/overlays/hetzner, which does not render — wire a real overlay instead")
else
  echo "  OK no workflow references the legacy hetzner overlay"
fi

echo "### helm aivo-service — model gateway with its per-env values (NetworkPolicy + helm test pod)"
for env in staging production; do
  ns="$(node -e "console.log(require('./ci/components.json').environments['${env}'].namespace)")"
  if helm template model-serving-svc infra/helm/aivo-service \
    -f "infra/helm/aivo-service/values-${env}.yaml" \
    -f "infra/helm/aivo-service/values-${env}-model-serving-svc.yaml" \
    --set serviceName=model-serving-svc \
    --set "image.repository=${PREFIX}/aivo-model-serving-svc" \
    --set "image.digest=${DUMMY_DIGEST}" \
    -n "${ns}" 2>/dev/null > "infra/helm/aivo-service/.render-model-serving-${env}.yaml"; then
    if kc < "infra/helm/aivo-service/.render-model-serving-${env}.yaml" \
       && grep -q '^kind: NetworkPolicy$' "infra/helm/aivo-service/.render-model-serving-${env}.yaml"; then
      echo "  OK helm/model-serving-svc/${env}"
    else
      FAILURES+=("helm model-serving-svc ${env}: kubeconform failed or no NetworkPolicy rendered")
    fi
  else
    FAILURES+=("helm model-serving-svc ${env}: render failed")
  fi
  rm -f "infra/helm/aivo-service/.render-model-serving-${env}.yaml"
done

echo "### network-policy semantic render gate (selectors, default-deny, no hosted egress, security fields)"
if node scripts/ci/check-network-policy-render.mjs --self-test >/dev/null 2>&1 \
   && node scripts/ci/check-network-policy-render.mjs >/dev/null 2>&1; then
  echo "  OK check-network-policy-render"
else
  FAILURES+=("network-policy render gate failed (run: node scripts/ci/check-network-policy-render.mjs)")
fi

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

echo "### helm aivo-service — ServiceMonitor selection + scrape credential (every Helm release, both envs)"
# kubeconform above skips the ServiceMonitor CRD (-ignore-missing-schemas), so
# the scrape wiring is checked on the rendered objects here: the staging
# Prometheus selector label, and the scrape credential the ServiceMonitor and
# the pod must read from the same Secret key.
if node --test scripts/ci/__tests__/servicemonitor-render.test.mjs >/dev/null 2>&1; then
  echo "  OK servicemonitor-render"
else
  FAILURES+=("ServiceMonitor render test failed (run: node --test scripts/ci/__tests__/servicemonitor-render.test.mjs)")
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
