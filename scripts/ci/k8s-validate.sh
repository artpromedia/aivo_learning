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
#   - helm, every component       each helm service with values-<env>-<svc>.yaml
#                                 (SEC-2: must render a NetworkPolicy + ExternalSecret)
#   - secret scoping gate         scripts/ci/check-secret-scoping.mjs
#   - NetworkPolicy edge gate     scripts/ci/check-network-policy-edges.mjs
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
if grep -rhsE '^[^#]*(kustomize (build|edit)|-k |overlay_path:|kubectl apply).*overlays/hetzner' .github/workflows/ | grep -q .; then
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

echo "### helm aivo-service — EVERY helm component with its per-env values (SEC-2)"
# The exact deploy-from-manifest.sh shape for each component, so a per-service
# values file that does not render (or whose default-deny NetworkPolicy /
# scoped ExternalSecret went missing) fails here, not at deploy time.
for env in staging production; do
  ns="$(node -e "console.log(require('./ci/components.json').environments['${env}'].namespace)")"
  for svc in $(node -e "for (const c of require('./ci/components.json').components) if (c.deploy === 'helm') console.log(c.name)"); do
    args=(-f "infra/helm/aivo-service/values-${env}.yaml")
    [ -f "infra/helm/aivo-service/values-${env}-${svc}.yaml" ] && args+=(-f "infra/helm/aivo-service/values-${env}-${svc}.yaml")
    out="infra/helm/aivo-service/.render-${svc}-${env}.yaml"
    if helm template "${svc}" infra/helm/aivo-service "${args[@]}" \
      --set "serviceName=${svc}" \
      --set "image.repository=${PREFIX}/aivo-${svc}" \
      --set "image.digest=${DUMMY_DIGEST}" \
      -n "${ns}" 2>/dev/null > "${out}"; then
      if ! kc < "${out}" >/dev/null; then
        FAILURES+=("helm ${svc} ${env}: kubeconform failed")
      elif ! grep -q '^kind: NetworkPolicy$' "${out}"; then
        FAILURES+=("helm ${svc} ${env}: no NetworkPolicy rendered (SEC-2: every helm service is default-deny)")
      elif ! grep -q '^kind: ExternalSecret$' "${out}"; then
        FAILURES+=("helm ${svc} ${env}: no ExternalSecret rendered")
      fi
    else
      FAILURES+=("helm ${svc} ${env}: render failed")
    fi
    rm -f "${out}"
  done
  echo "  rendered every helm component for ${env}"
done

echo "### secret scoping gate (SEC-2: each service gets exactly the secrets its code reads)"
if node scripts/ci/check-secret-scoping.mjs >/dev/null 2>&1; then
  echo "  OK check-secret-scoping"
else
  FAILURES+=("secret scoping gate failed (run: node scripts/ci/check-secret-scoping.mjs)")
fi

echo "### network-policy caller/callee edge gate (SEC-2: code-named edges = rendered allowances)"
if node scripts/ci/check-network-policy-edges.mjs >/dev/null 2>&1; then
  echo "  OK check-network-policy-edges"
else
  FAILURES+=("network-policy edge gate failed (run: node scripts/ci/check-network-policy-edges.mjs)")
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
