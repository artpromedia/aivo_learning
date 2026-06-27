#!/usr/bin/env bash
# =============================================================================
# deploy-from-manifest.sh
# -----------------------------------------------------------------------------
# Digest-pinned, fail-closed deploy driven by a release manifest +
# ci/components.json. Never deploys a mutable tag — every image MUST be pinned
# by @sha256:<digest>, which the manifest guarantees and this script re-checks.
#
# Usage:
#   scripts/deploy/deploy-from-manifest.sh \
#     --manifest release/release-manifest.json \
#     --env staging|production \
#     [--only admin-svc,web-learner] [--dry-run]
#
# Deploy methods (resolved from components.json field "deploy"):
#   helm              -> helm upgrade --install <name> infra/helm/aivo-service
#                          -f values-<env>.yaml --set serviceName / image.* --atomic --wait
#   kustomize-web     -> overlayBase/<env>: kustomize edit set image; kubectl apply
#   kustomize-overlay -> overlayBase (fixed path): kustomize edit set image; kubectl apply
#   eas               -> skipped in cluster deploy (mobile)
#
# After each deploy: kubectl -n <ns> rollout status deployment/<k8sDeployment>.
# Collects ALL failures and exits non-zero if any component failed (no partial
# green). --dry-run renders/prints without applying.
#
# Requires: jq, kubectl, helm, kustomize. (jq assumed present.)
# Kubeconfig: expected at $KUBECONFIG or $HOME/.kube/config (caller writes it
# from STAGING_KUBE_CONFIG / PRODUCTION_KUBE_CONFIG).
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
COMPONENTS_JSON="${COMPONENTS_JSON:-${REPO_ROOT}/ci/components.json}"
HELM_TIMEOUT="${HELM_TIMEOUT:-5m}"
ROLLOUT_TIMEOUT="${ROLLOUT_TIMEOUT:-300s}"

MANIFEST=""
ENVIRONMENT=""
ONLY=""
DRY_RUN=0

usage() {
  cat >&2 <<'EOF'
Usage: deploy-from-manifest.sh --manifest <path> --env <staging|production> [--only a,b] [--dry-run]
EOF
}

die() { echo "ERROR: $*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --manifest) MANIFEST="${2:-}"; shift 2 ;;
    --env)      ENVIRONMENT="${2:-}"; shift 2 ;;
    --only)     ONLY="${2:-}"; shift 2 ;;
    --dry-run)  DRY_RUN=1; shift ;;
    -h|--help)  usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

[ -n "${MANIFEST}" ] || { usage; die "--manifest is required"; }
[ -f "${MANIFEST}" ] || die "manifest not found: ${MANIFEST}"
[ -f "${COMPONENTS_JSON}" ] || die "components.json not found: ${COMPONENTS_JSON}"
case "${ENVIRONMENT}" in
  staging|production) : ;;
  *) usage; die "--env must be staging or production" ;;
esac

command -v jq >/dev/null 2>&1 || die "jq is required"

# Tooling required only for a real apply (dry-run still renders, so we need them too).
NAMESPACE="$(jq -r --arg e "${ENVIRONMENT}" '.environments[$e].namespace // empty' "${COMPONENTS_JSON}")"
[ -n "${NAMESPACE}" ] || die "no namespace for environment '${ENVIRONMENT}' in components.json"

# Build the requested set.
declare -A WANT=()
if [ -n "${ONLY}" ]; then
  IFS=',' read -r -a only_arr <<< "${ONLY}"
  for c in "${only_arr[@]}"; do
    c="$(echo "${c}" | tr -d '[:space:]')"
    [ -n "${c}" ] && WANT["${c}"]=1
  done
fi

# Helpers to read a component field from components.json.
comp_field() { # <name> <jq-path-from-component>
  jq -r --arg n "$1" \
    '.components[] | select(.name==$n) | '"$2"' // empty' "${COMPONENTS_JSON}"
}

echo "=== deploy-from-manifest ==="
echo "  env=${ENVIRONMENT} namespace=${NAMESPACE} dry-run=${DRY_RUN}"
echo "  manifest=${MANIFEST}"
[ -n "${ONLY}" ] && echo "  only=${ONLY}"

# Iterate over images in the manifest.
mapfile -t IMAGE_NAMES < <(jq -r '.images | keys[]' "${MANIFEST}")
[ "${#IMAGE_NAMES[@]}" -gt 0 ] || die "manifest has no images"

FAILURES=()
DEPLOYED=()
SKIPPED=()

deploy_helm() { # name digest
  local name="$1" digest="$2"
  local repo k8s values
  # Full image repo (for logging) = imagePrefix/<image>.
  repo="$(jq -r --arg n "${name}" '.imagePrefix as $p | .components[] | select(.name==$n) | "\($p)/\(.image)"' "${COMPONENTS_JSON}")"
  k8s="$(comp_field "${name}" '.k8sDeployment')"
  [ -n "${repo}" ] || { FAILURES+=("${name}: cannot resolve image repository"); return 1; }
  [ -n "${k8s}" ] || { FAILURES+=("${name}: no k8sDeployment"); return 1; }
  values="${REPO_ROOT}/infra/helm/aivo-service/values-${ENVIRONMENT}.yaml"
  [ -f "${values}" ] || { FAILURES+=("${name}: missing helm values file ${values}"); return 1; }

  # The chart's image.repository is the FULL image repo (imagePrefix/<image>,
  # e.g. ghcr.io/artpromedia/aivo-identity-svc) and is pinned via image.digest.
  # Pass the full repo + the digest — never a prefix and never a tag.
  local cmd
  cmd=(helm upgrade --install "${name}" "${REPO_ROOT}/infra/helm/aivo-service"
    -f "${values}"
    --set "serviceName=${name}"
    --set "image.repository=${repo}"
    --set "image.digest=${digest}"
    -n "${NAMESPACE}" --atomic --wait --timeout "${HELM_TIMEOUT}")

  if [ "${DRY_RUN}" -eq 1 ]; then
    echo "DRY-RUN [helm] ${name} -> ${repo}@${digest}"
    # helm template renders locally without contacting the cluster (unlike
    # `helm upgrade --dry-run`, which still needs cluster access for --atomic/--wait).
    if ! helm template "${name}" "${REPO_ROOT}/infra/helm/aivo-service" \
      -f "${values}" \
      --set "serviceName=${name}" \
      --set "image.repository=${repo}" \
      --set "image.digest=${digest}" \
      -n "${NAMESPACE}" >/dev/null; then
      FAILURES+=("${name}: helm dry-run render failed")
      return 1
    fi
    return 0
  fi
  echo ">>> helm deploy ${name} (${repo}@${digest})"
  if ! "${cmd[@]}"; then FAILURES+=("${name}: helm upgrade failed"); return 1; fi
  rollout_status "${k8s}" "${name}" || return 1
  return 0
}

deploy_kustomize() { # name digest <overlay-dir>
  local name="$1" digest="$2" overlay="$3"
  local repo k8s img_name
  repo="$(jq -r --arg n "${name}" '.imagePrefix as $p | .components[] | select(.name==$n) | "\($p)/\(.image)"' "${COMPONENTS_JSON}")"
  k8s="$(comp_field "${name}" '.k8sDeployment')"
  img_name="$(comp_field "${name}" '.kustomizeImageName')"
  [ -n "${repo}" ] || { FAILURES+=("${name}: cannot resolve image repository"); return 1; }
  [ -n "${k8s}" ] || { FAILURES+=("${name}: no k8sDeployment"); return 1; }
  [ -n "${img_name}" ] || { FAILURES+=("${name}: no kustomizeImageName"); return 1; }
  [ -d "${overlay}" ] || { FAILURES+=("${name}: overlay dir not found ${overlay}"); return 1; }

  if [ "${DRY_RUN}" -eq 1 ]; then
    echo "DRY-RUN [kustomize] ${name} -> ${img_name}=${repo}@${digest} (overlay ${overlay})"
    # The overlay uses relative resources (e.g. ../../base), so we must edit in
    # place to render — but a dry-run must NEVER leave the working tree mutated.
    # Back up the kustomization file, render, then restore it verbatim.
    local kfile=""
    for cand in kustomization.yaml kustomization.yml Kustomization; do
      [ -f "${overlay}/${cand}" ] && kfile="${overlay}/${cand}" && break
    done
    [ -n "${kfile}" ] || { FAILURES+=("${name}: no kustomization file in ${overlay}"); return 1; }
    local backup
    backup="$(mktemp)"
    cp "${kfile}" "${backup}"
    local ok=1
    ( cd "${overlay}" \
      && kustomize edit set image "${img_name}=${repo}@${digest}" \
      && kustomize build . | grep -E "image:" ) || ok=0
    cp "${backup}" "${kfile}"   # restore — dry-run leaves no trace
    rm -f "${backup}"
    if [ "${ok}" -ne 1 ]; then FAILURES+=("${name}: kustomize dry-run render failed"); return 1; fi
    return 0
  fi
  echo ">>> kustomize deploy ${name} (${repo}@${digest})"
  if ! ( cd "${overlay}" \
      && kustomize edit set image "${img_name}=${repo}@${digest}" \
      && kustomize build . | kubectl apply -n "${NAMESPACE}" --server-side --field-manager=aivo-cd --force-conflicts -f - ); then
    FAILURES+=("${name}: kustomize apply failed")
    return 1
  fi
  rollout_status "${k8s}" "${name}" || return 1
  return 0
}

rollout_status() { # k8sDeployment name
  local k8s="$1" name="$2"
  echo "    rollout status deployment/${k8s} (ns=${NAMESPACE})"
  if ! kubectl -n "${NAMESPACE}" rollout status "deployment/${k8s}" --timeout="${ROLLOUT_TIMEOUT}"; then
    FAILURES+=("${name}: rollout status failed for deployment/${k8s}")
    return 1
  fi
  return 0
}

IMAGE_PREFIX="$(jq -r '.imagePrefix' "${COMPONENTS_JSON}")"
[ -n "${IMAGE_PREFIX}" ] && [ "${IMAGE_PREFIX}" != "null" ] || die "no imagePrefix in components.json"

for name in "${IMAGE_NAMES[@]}"; do
  # --only accepts component NAMES and/or KINDS (node-service | python-service |
  # webapp). deploy-staging passes kinds ("node-service,python-service") to deploy
  # the backend while the kustomize web flow owns the webapps; a name list still works.
  if [ -n "${ONLY}" ]; then
    only_kind="$(comp_field "${name}" '.kind')"
    if [ -z "${WANT[${name}]:-}" ] && [ -z "${WANT[${only_kind}]:-}" ]; then
      continue
    fi
  fi

  digest="$(jq -r --arg n "${name}" '.images[$n].digest // empty' "${MANIFEST}")"
  if [ -z "${digest}" ]; then
    FAILURES+=("${name}: no digest in manifest"); continue
  fi
  # Fail closed: must be an @sha256 digest.
  case "${digest}" in
    sha256:*) : ;;
    *) FAILURES+=("${name}: image not pinned by @sha256 (got '${digest}')"); continue ;;
  esac

  deploy_method="$(comp_field "${name}" '.deploy')"
  if [ -z "${deploy_method}" ]; then
    FAILURES+=("${name}: unknown component (not in components.json)"); continue
  fi

  case "${deploy_method}" in
    helm)
      if deploy_helm "${name}" "${digest}"; then DEPLOYED+=("${name}"); fi
      ;;
    kustomize-web)
      base="$(comp_field "${name}" '.overlayBase')"
      deploy_kustomize "${name}" "${digest}" "${REPO_ROOT}/${base}/${ENVIRONMENT}" \
        && DEPLOYED+=("${name}")
      ;;
    kustomize-overlay)
      base="$(comp_field "${name}" '.overlayBase')"
      deploy_kustomize "${name}" "${digest}" "${REPO_ROOT}/${base}" \
        && DEPLOYED+=("${name}")
      ;;
    eas)
      echo "    skip ${name} (deploy=eas, mobile — not a cluster deploy)"
      SKIPPED+=("${name}")
      ;;
    *)
      FAILURES+=("${name}: unsupported deploy method '${deploy_method}'")
      ;;
  esac
done

# --- requested-but-missing check (e.g. --only listed an absent component) ----
if [ -n "${ONLY}" ]; then
  for c in "${!WANT[@]}"; do
    found=0
    for n in "${IMAGE_NAMES[@]}"; do [ "${n}" = "${c}" ] && found=1 && break; done
    [ "${found}" -eq 0 ] && FAILURES+=("${c}: requested via --only but absent from manifest")
  done
fi

echo
echo "==================== deploy summary (${ENVIRONMENT}) ===================="
echo "deployed: ${DEPLOYED[*]:-<none>}"
echo "skipped:  ${SKIPPED[*]:-<none>}"
if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo "FAILURES:" >&2
  for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
if [ "${#DEPLOYED[@]}" -eq 0 ] && [ "${#SKIPPED[@]}" -eq 0 ]; then
  die "nothing was deployed"
fi
echo "OK: all requested components deployed and healthy."
