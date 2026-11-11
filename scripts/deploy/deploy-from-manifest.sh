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
# Deploy prerequisites (components.json "deployPrerequisites"): a component may
# declare operator-provisioned cluster objects (a ConfigMap / Secret whose
# contents are never committed) that its pods mount NON-optionally. When one is
# absent from the target namespace the component is HELD — skipped with a loud
# ::warning naming the object and its runbook — instead of wedging the whole
# release on a pod that can never mount (Deploy — Staging #717: model-serving-svc
# waited HELM_TIMEOUT on `configmap "model-serving-workload-trust" not found`,
# and every other service's certification went red with it). A held component
# never counts as deployed: the hold is printed in the summary and the pipeline
# stays green for the components that CAN roll. Lifting the hold = provisioning
# the object; the very next deploy installs the release.
#
# Requires: jq, kubectl, helm, kustomize. (jq assumed present.)
# Kubeconfig: expected at $KUBECONFIG or $HOME/.kube/config (caller writes it
# from STAGING_KUBE_CONFIG / PRODUCTION_KUBE_CONFIG).
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
COMPONENTS_JSON="${COMPONENTS_JSON:-${REPO_ROOT}/ci/components.json}"
# 10m: a cold-node GHCR pull alone was measured at 3m32s (staging #720,
# tutor-svc) and a 3-replica rolling update follows it; 5m timed out a
# rollout whose pods were all healthy.
HELM_TIMEOUT="${HELM_TIMEOUT:-10m}"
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

# Effective probe handler the chart will render. The chart default is httpGet
# (.Values.useTcpProbes false); a values file may flip it to a tcpSocket check.
# The helm preflight uses this to strip the *other* (stale) handler off a live
# Deployment before upgrading, so a strategic-merge patch can't end up carrying
# both handlers (which the API server rejects: "may not specify more than 1
# handler type"). The deploy passes only serviceName/image via --set, so no
# per-release override of useTcpProbes is in play here.
USE_TCP_PROBES=false
for _vf in "${REPO_ROOT}/infra/helm/aivo-service/values.yaml" \
           "${REPO_ROOT}/infra/helm/aivo-service/values-${ENVIRONMENT}.yaml"; do
  if [ -f "${_vf}" ] && grep -Eq '^[[:space:]]*useTcpProbes:[[:space:]]*true([[:space:]]|$)' "${_vf}"; then
    USE_TCP_PROBES=true
  fi
done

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
HELD=()
# Structured twins of HELD for the machine-readable deploy report.
HELD_NAMES=()
HELD_MISSING=()

# -----------------------------------------------------------------------------
# helm_has_deployed_revision: 0 when the release has at least one revision in
# status "deployed" (i.e. something to roll back TO), 1 otherwise — a release
# that never got past its first install has only failed/pending revisions.
# -----------------------------------------------------------------------------
helm_has_deployed_revision() { # release
  local release="$1"
  helm history "${release}" -n "${NAMESPACE}" -o json 2>/dev/null \
    | jq -e 'map(select(.status == "deployed")) | length > 0' >/dev/null 2>&1
}

# -----------------------------------------------------------------------------
# missing_deploy_prerequisites: print one "<kind>/<name>" line per declared
# deployPrerequisites entry that does NOT exist in the target namespace. Empty
# output = nothing missing (or nothing declared). Kinds are the k8s resource
# names kubectl accepts (configmap, secret). Fail-closed on a kubectl error: an
# unreadable object is reported as missing, so a flaky API read can only HOLD a
# component (retried by the next run), never install one onto a missing mount.
# -----------------------------------------------------------------------------
missing_deploy_prerequisites() { # name
  local name="$1" line kind obj
  while IFS= read -r line; do
    [ -n "${line}" ] || continue
    kind="${line%%/*}"; obj="${line#*/}"
    if ! kubectl -n "${NAMESPACE}" get "${kind}" "${obj}" >/dev/null 2>&1; then
      echo "${kind}/${obj}"
    fi
  done < <(jq -r --arg n "${name}" \
    '.components[] | select(.name==$n) | (.deployPrerequisites // [])[] | "\(.kind)/\(.name)"' \
    "${COMPONENTS_JSON}")
}

# hold_component: record a HELD component (never a failure) and shout it —
# once per component per run — with the runbook that lifts the hold. A release
# left behind by an earlier failed FIRST install (only failed revisions, stuck
# pods that can never mount) is uninstalled so the namespace carries no
# half-installed remnant while the hold stands.
hold_component() { # name "<kind>/<name> ..."
  local name="$1" missing="$2" runbook reason
  runbook="$(comp_field "${name}" '(.deployPrerequisites // [])[0].runbook')"
  reason="$(comp_field "${name}" '(.deployPrerequisites // [])[0].reason')"
  echo "    HELD ${name}: prerequisite(s) not provisioned in ${NAMESPACE}: ${missing}"
  echo "::warning title=Deploy held — ${name}::${name} is HELD in ${ENVIRONMENT} (namespace ${NAMESPACE}): ${missing} not found.${reason:+ ${reason}.} Provision it${runbook:+ per ${runbook}} and re-run the deploy — the component installs on the next run. Every other component still deploys."
  HELD+=("${name} (missing ${missing})")
  HELD_NAMES+=("${name}"); HELD_MISSING+=("${missing}")
  if helm status "${name}" -n "${NAMESPACE}" >/dev/null 2>&1 \
     && ! helm_has_deployed_revision "${name}"; then
    echo "    HELD ${name}: uninstalling the never-deployed release left by a failed first install"
    helm uninstall "${name}" -n "${NAMESPACE}" --wait --timeout 90s >/dev/null 2>&1 \
      || echo "    HELD ${name}: WARN could not uninstall the failed release (helm -n ${NAMESPACE} history ${name})"
  fi
}

# -----------------------------------------------------------------------------
# helm_preflight: reconcile cluster state that makes `helm upgrade --install`
# fail-closed on a namespace whose objects were created out-of-band (the legacy
# kustomize/:latest flow). Idempotent and fail-soft — a preflight hiccup must
# never abort the deploy; the upgrade itself stays the gate. Targets only the
# release's own objects (chart fullname == release name == component name).
# Addresses three failure classes seen in staging:
#   1. "another operation (install/upgrade/rollback) is in progress" — a release
#      left in pending-* by a previous run that was killed mid-upgrade. Roll it
#      back (or clear it) so the next upgrade isn't blocked.
#   2. "<obj> exists and cannot be imported ... missing key app.kubernetes.io/
#      managed-by: must be set to Helm" — a chart-owned object exists without
#      Helm ownership metadata. Stamp the label + annotations so --install can
#      adopt it instead of erroring.
#   3. "livenessProbe.tcpSocket: may not specify more than 1 handler type" — the
#      live Deployment carries a probe handler the chart no longer renders; a
#      strategic-merge patch keeps BOTH. Strip the stale handler first.
# -----------------------------------------------------------------------------
helm_preflight() { # release k8sDeployment
  local release="$1" k8s="$2"

  # (1) Clear a stuck pending-* release.
  local status
  status="$(helm status "${release}" -n "${NAMESPACE}" -o json 2>/dev/null \
            | jq -r '.info.status // empty' 2>/dev/null || true)"
  case "${status}" in
    pending-install|pending-upgrade|pending-rollback)
      echo "    preflight: ${release} stuck in '${status}' — clearing the lock"
      if ! helm rollback "${release}" -n "${NAMESPACE}" --wait --timeout 90s 2>/dev/null; then
        echo "    preflight: rollback failed; uninstalling stuck pending release"
        helm uninstall "${release}" -n "${NAMESPACE}" --wait --timeout 90s 2>/dev/null || true
      fi
      ;;
  esac

  # (2) Adopt chart-managed objects created out-of-band. Metadata-only change;
  # safe to re-run. Kinds the chart can emit, all named after the release.
  local kind owner
  for kind in poddisruptionbudget service configmap serviceaccount \
              horizontalpodautoscaler servicemonitor networkpolicy deployment; do
    kubectl -n "${NAMESPACE}" get "${kind}" "${release}" >/dev/null 2>&1 || continue
    owner="$(kubectl -n "${NAMESPACE}" get "${kind}" "${release}" \
             -o 'jsonpath={.metadata.labels.app\.kubernetes\.io/managed-by}' 2>/dev/null || true)"
    [ "${owner}" = "Helm" ] && continue
    echo "    preflight: adopting ${kind}/${release} into Helm release"
    kubectl -n "${NAMESPACE}" label "${kind}" "${release}" \
      "app.kubernetes.io/managed-by=Helm" --overwrite >/dev/null 2>&1 || true
    kubectl -n "${NAMESPACE}" annotate "${kind}" "${release}" \
      "meta.helm.sh/release-name=${release}" \
      "meta.helm.sh/release-namespace=${NAMESPACE}" --overwrite >/dev/null 2>&1 || true
  done

  # (3) Strip stale-handler probes off the live Deployment so the upgrade's
  # strategic-merge patch doesn't end up with two handler types. NOTE: the
  # handler sub-object alone cannot be removed — a probe with no handler is
  # itself invalid ("must specify a handler type") and the API server rejects
  # the patch. Remove the WHOLE probe instead; the very next helm upgrade
  # re-renders it with the chart's handler, and the pod spec is unchanged
  # until that upgrade lands (probe removal alone doesn't restart pods
  # unsafely — kubelet just stops probing until the new template rolls).
  local stale_handler="tcpSocket" p
  [ "${USE_TCP_PROBES}" = "true" ] && stale_handler="httpGet"
  if kubectl -n "${NAMESPACE}" get deployment "${k8s}" >/dev/null 2>&1; then
    for p in livenessProbe readinessProbe startupProbe; do
      if kubectl -n "${NAMESPACE}" get deployment "${k8s}" \
           -o "jsonpath={.spec.template.spec.containers[0].${p}.${stale_handler}}" 2>/dev/null \
           | grep -q .; then
        echo "    preflight: removing stale ${p} (${stale_handler}) from deployment/${k8s}"
        if ! kubectl -n "${NAMESPACE}" patch deployment "${k8s}" --type=json \
          -p "[{\"op\":\"remove\",\"path\":\"/spec/template/spec/containers/0/${p}\"}]" \
          >/dev/null 2>&1; then
          echo "    preflight: WARN could not remove ${p} from deployment/${k8s}"
        fi
      fi
    done
  fi

  # (4) "spec.selector ... field is immutable" — a legacy Deployment's selector
  # can never be patched to the chart's canonical selectorLabels (the old
  # kustomize flow set only app.kubernetes.io/name; the chart adds
  # app.kubernetes.io/instance, and Kubernetes forbids selector changes even
  # as additions). Upgrading over such an adopted object fails, and the
  # post-failure rollback re-fails identically, wedging the release. The ONLY
  # way Kubernetes allows a selector change is delete + recreate, so do that
  # deliberately here: the legacy objects this targets are scaled to zero
  # (nothing to interrupt), and even for a live one a logged recreate beats a
  # permanently undeployable service — the very next upgrade recreates the
  # Deployment and the fail-closed rollout gate still decides the outcome.
  if kubectl -n "${NAMESPACE}" get deployment "${k8s}" >/dev/null 2>&1; then
    local live_sel want_sel
    live_sel="$(kubectl -n "${NAMESPACE}" get deployment "${k8s}" -o json 2>/dev/null \
                | jq -cS '.spec.selector.matchLabels // {}' 2>/dev/null || echo '{}')"
    want_sel="$(jq -cnS --arg n "${release}" \
                '{"app.kubernetes.io/instance":$n,"app.kubernetes.io/name":$n}')"
    if [ "${live_sel}" != "${want_sel}" ]; then
      echo "    preflight: deployment/${k8s} live selector ${live_sel} != chart selector ${want_sel} (immutable field) — deleting so the upgrade recreates it"
      if ! kubectl -n "${NAMESPACE}" delete deployment "${k8s}" --wait=true --timeout=60s; then
        echo "    preflight: WARN could not delete deployment/${k8s}; the upgrade will fail on the immutable selector"
      fi
    fi
  fi
}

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

  # Optional per-service override file (loaded AFTER the shared values file so
  # service-specific keys take precedence). Pattern: values-<env>-<name>.yaml.
  # Create one to inject a per-service envFrom, agentScorecard, or any other
  # key the shared values file cannot carry for a single service only.
  local svc_values="${REPO_ROOT}/infra/helm/aivo-service/values-${ENVIRONMENT}-${name}.yaml"

  # The chart's image.repository is the FULL image repo (imagePrefix/<image>,
  # e.g. ghcr.io/artpromedia/aivo-identity-svc) and is pinned via image.digest.
  # Pass the full repo + the digest — never a prefix and never a tag.
  # NOTE: --wait but NOT --atomic. Atomic rolls back the instant the upgrade
  # fails, deleting the very pods whose events/logs say WHY it failed — every
  # "context deadline exceeded" became undiagnosable. Instead: wait, and on
  # failure capture diagnostics FIRST, then roll back explicitly below (same
  # end state as --atomic, but the failure explains itself in the CI log).
  local cmd
  cmd=(helm upgrade --install "${name}" "${REPO_ROOT}/infra/helm/aivo-service"
    -f "${values}")
  [ -f "${svc_values}" ] && cmd+=(-f "${svc_values}")
  cmd+=(--set "serviceName=${name}"
    --set "image.repository=${repo}"
    --set "image.digest=${digest}"
    -n "${NAMESPACE}" --wait --timeout "${HELM_TIMEOUT}")

  if [ "${DRY_RUN}" -eq 1 ]; then
    echo "DRY-RUN [helm] ${name} -> ${repo}@${digest}"
    # helm template renders locally without contacting the cluster (unlike
    # `helm upgrade --dry-run`, which still needs cluster access for --atomic/--wait).
    local dry_cmd
    dry_cmd=(helm template "${name}" "${REPO_ROOT}/infra/helm/aivo-service"
      -f "${values}")
    [ -f "${svc_values}" ] && dry_cmd+=(-f "${svc_values}")
    dry_cmd+=(--set "serviceName=${name}"
      --set "image.repository=${repo}"
      --set "image.digest=${digest}"
      -n "${NAMESPACE}")
    if ! "${dry_cmd[@]}" >/dev/null; then
      FAILURES+=("${name}: helm dry-run render failed")
      return 1
    fi
    return 0
  fi
  echo ">>> helm deploy ${name} (${repo}@${digest})"
  # Reconcile pre-existing / out-of-band cluster state so the upgrade isn't
  # blocked by stuck locks, un-adopted objects, or a stale probe handler.
  helm_preflight "${name}" "${k8s}"
  # Is there a deployed revision to roll back TO? Decided BEFORE the upgrade:
  # a first install that fails has nothing to roll back to ("release has no 0
  # version", Deploy — Staging #717), and the honest recovery is the one
  # `helm install --atomic` performs — uninstall, so the next run starts clean
  # instead of leaving pods that can never start plus a failed-only release.
  local had_deployed=0
  helm_has_deployed_revision "${name}" && had_deployed=1
  if ! "${cmd[@]}"; then
    FAILURES+=("${name}: helm upgrade failed")
    diagnose_service "${k8s}" "${name}"
    if [ "${had_deployed}" -eq 1 ]; then
      # Fast rollback (not HELM_TIMEOUT): the prior ReplicaSet's pods are still
      # up (maxUnavailable:0 kept them while the new ones never went Ready), so
      # rollback is near-instant. A short timeout also keeps a fleet of failures
      # from blowing the job's wall-clock cap before every service is attempted.
      echo "    rolling back ${name} after failed upgrade..."
      if ! helm rollback "${name}" -n "${NAMESPACE}" --wait --timeout 90s; then
        FAILURES+=("${name}: post-failure rollback ALSO failed — release may need manual repair (helm -n ${NAMESPACE} history ${name})")
      fi
    else
      echo "    first install of ${name} failed — no deployed revision to roll back to; uninstalling (same end state as helm install --atomic)..."
      if ! helm uninstall "${name}" -n "${NAMESPACE}" --wait --timeout 90s; then
        FAILURES+=("${name}: post-failure uninstall ALSO failed — release may need manual repair (helm -n ${NAMESPACE} history ${name})")
      fi
    fi
    return 1
  fi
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
    diagnose_service "${k8s}" "${name}"
    return 1
  fi
  return 0
}

# diagnose_service: on a failed upgrade/rollout, print WHY while the broken
# pods still exist — pod table, describe tail (events), and container logs
# (current + previous). This is what turned the week-long web-learner failure
# from "timed out waiting for the condition" into "relation learners already
# exists". Fail-soft: diagnostics must never abort the deploy loop.
diagnose_service() { # k8sDeployment name
  local k8s="$1" name="$2" p
  echo "    --- diagnostics: ${name} (deployment/${k8s}) ---"
  kubectl -n "${NAMESPACE}" get pods --no-headers 2>/dev/null \
    | awk -v d="${k8s}-" 'index($1, d) == 1' || true
  for p in $(kubectl -n "${NAMESPACE}" get pods --no-headers 2>/dev/null \
               | awk -v d="${k8s}-" 'index($1, d)==1 && ($3 != "Running" || $2 !~ /^([0-9]+)\/\1$/) {print $1}'); do
    echo "    --- describe pod/${p} (tail) ---"
    kubectl -n "${NAMESPACE}" describe pod "${p}" 2>/dev/null | tail -n 25 || true
    echo "    --- logs pod/${p} (tail) ---"
    kubectl -n "${NAMESPACE}" logs "${p}" --all-containers --tail=30 --timestamps 2>/dev/null || true
    # A failing probe logs its cause once, then minutes of access lines bury it.
    echo "    --- logs pod/${p} (probe access lines removed, tail) ---"
    kubectl -n "${NAMESPACE}" logs "${p}" --all-containers --timestamps 2>/dev/null \
      | grep -Ev '"GET /([a-z0-9-]+/)*(readyz|livez|healthz|health)[^ ]* HTTP/' \
      | tail -n 30 || true
    echo "    --- logs pod/${p} (previous container, if any) ---"
    kubectl -n "${NAMESPACE}" logs "${p}" --all-containers --tail=30 --timestamps --previous 2>/dev/null || true
  done
  # A pod stuck on `secret "<release>-external" not found` is only the symptom:
  # the ExternalSecret that should have materialized it failed to sync, and
  # its status says why (which remote key/property the store does not hold).
  # Conditions carry key NAMES and reasons, never secret values. Production
  # Deploy #117 lost model-serving-svc's first install to this with no cause
  # in the log.
  if kubectl -n "${NAMESPACE}" get externalsecret "${k8s}" >/dev/null 2>&1; then
    echo "    --- externalsecret/${k8s} (sync status) ---"
    kubectl -n "${NAMESPACE}" get externalsecret "${k8s}" \
      -o jsonpath='{range .status.conditions[*]}{.type}={.status} reason={.reason} message={.message}{"\n"}{end}' 2>/dev/null || true
    kubectl -n "${NAMESPACE}" get events --field-selector "involvedObject.kind=ExternalSecret,involvedObject.name=${k8s}" \
      --sort-by=.lastTimestamp -o custom-columns=TYPE:.type,REASON:.reason,MESSAGE:.message --no-headers 2>/dev/null | tail -n 5 || true
    if ! kubectl -n "${NAMESPACE}" get secret "${k8s}-external" >/dev/null 2>&1; then
      echo "    secret/${k8s}-external does NOT exist — the ExternalSecret above never synced; add the missing key(s) to the secret store, then re-run the deploy."
    fi
  fi
  echo "    --- end diagnostics: ${name} ---"
}

IMAGE_PREFIX="$(jq -r '.imagePrefix' "${COMPONENTS_JSON}")"
[ -n "${IMAGE_PREFIX}" ] && [ "${IMAGE_PREFIX}" != "null" ] || die "no imagePrefix in components.json"

# -----------------------------------------------------------------------------
# Bootstrap ordering (2026-08 district dashboard outage): the enterprise
# feature-flags ConfigMap must exist in the namespace BEFORE any Helm service
# that mounts it. admin-svc envFroms aivo-enterprise-flags NON-OPTIONALLY
# (values-<env>-admin-svc.yaml) — its pods refuse to start without the map,
# which is the intended fail-closed behavior, so the deploy applies the map
# first. Idempotent (kubectl apply); FAIL-CLOSED on error: proceeding without
# it would either wedge the rollout (non-optional mount) or, worse, ship pods
# that silently miss the platform's flag record. Skipped in dry-run (no
# cluster access) — the render check still proves the reference.
# -----------------------------------------------------------------------------
ENTERPRISE_FLAGS_CM="${REPO_ROOT}/infra/k8s/base/enterprise/feature-flags-configmap.yaml"
if [ "${DRY_RUN}" -eq 0 ]; then
  [ -f "${ENTERPRISE_FLAGS_CM}" ] || die "enterprise flags ConfigMap not found: ${ENTERPRISE_FLAGS_CM}"
  echo ">>> applying aivo-enterprise-flags ConfigMap to ${NAMESPACE} (pre-Helm bootstrap)"
  kubectl apply -n "${NAMESPACE}" -f "${ENTERPRISE_FLAGS_CM}" \
    || die "failed to apply aivo-enterprise-flags to ${NAMESPACE} — refusing to deploy services that mount it non-optionally"
fi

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

  # Operator-provisioned prerequisites (see header): absent ⇒ HELD, not failed.
  # Skipped in dry-run (no cluster access) — the render check still proves the
  # chart references the object; the declared list is printed for the record.
  case "${deploy_method}" in
    helm|kustomize-web|kustomize-overlay)
      if [ "${DRY_RUN}" -eq 1 ]; then
        declared="$(jq -r --arg n "${name}" \
          '.components[] | select(.name==$n) | (.deployPrerequisites // []) | map("\(.kind)/\(.name)") | join(" ")' \
          "${COMPONENTS_JSON}")"
        [ -n "${declared}" ] && echo "DRY-RUN [prerequisites] ${name} requires: ${declared} (not checked without a cluster)"
      else
        missing="$(missing_deploy_prerequisites "${name}" | xargs || true)"
        if [ -n "${missing}" ]; then
          hold_component "${name}" "${missing}"
          continue
        fi
      fi
      ;;
  esac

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

# -----------------------------------------------------------------------------
# Ops images (manifest.opsImages; components.json kind=ops-image,
# deploy=cronjob-manifest — C08 backup-dr). NOT service rollouts: each one is
# a digest-pinned operational image whose CronJob template is bound from the
# manifest by scripts/deploy/render-backup-dr-cronjob.mjs — the renderer
# REFUSES an absent, all-zero or mismatched pin — and applied to the
# component's FIXED namespace (components.json "namespace", e.g. aivo-system).
# Selected by --only <name> or the kind "ops-image" (everything when --only is
# empty). Operator-provisioned prerequisites HOLD it like any other component.
# COMMITTED support objects (components.json "supportManifests": the
# ServiceAccount / Role / RoleBinding / receipts PVC the CronJob's pods need)
# are applied to the same namespace BEFORE the rendered CronJob, so a Job can
# never wedge on a missing SA or an unbound PVC.
# -----------------------------------------------------------------------------
mapfile -t OPS_NAMES < <(jq -r '(.opsImages // {}) | keys[]' "${MANIFEST}")
for name in "${OPS_NAMES[@]}"; do
  if [ -n "${ONLY}" ]; then
    only_kind="$(comp_field "${name}" '.kind')"
    if [ -z "${WANT[${name}]:-}" ] && [ -z "${WANT[${only_kind}]:-}" ]; then
      continue
    fi
  fi
  digest="$(jq -r --arg n "${name}" '.opsImages[$n].digest // empty' "${MANIFEST}")"
  case "${digest}" in
    sha256:*) : ;;
    *) FAILURES+=("${name}: ops image not pinned by @sha256 (got '${digest}')"); continue ;;
  esac
  deploy_method="$(comp_field "${name}" '.deploy')"
  if [ "${deploy_method}" != "cronjob-manifest" ]; then
    FAILURES+=("${name}: ops image with unsupported deploy method '${deploy_method:-<none>}'"); continue
  fi
  ops_ns="$(comp_field "${name}" '.namespace')"
  [ -n "${ops_ns}" ] || { FAILURES+=("${name}: cronjob-manifest component declares no namespace"); continue; }
  rendered="$(mktemp)"
  if ! node "${REPO_ROOT}/scripts/deploy/render-backup-dr-cronjob.mjs" \
        --manifest "${MANIFEST}" --components-json "${COMPONENTS_JSON}" \
        --component "${name}" --out "${rendered}"; then
    FAILURES+=("${name}: render from manifest FAILED (absent/zero/mismatched image pin)")
    rm -f "${rendered}"; continue
  fi
  declared="$(jq -r --arg n "${name}" \
    '.components[] | select(.name==$n) | (.deployPrerequisites // []) | map("\(.kind)/\(.name)") | join(" ")' \
    "${COMPONENTS_JSON}")"
  supports="$(jq -r --arg n "${name}" '.components[] | select(.name==$n) | (.supportManifests // []) | join(" ")' "${COMPONENTS_JSON}")"
  if [ "${DRY_RUN}" -eq 1 ]; then
    echo "DRY-RUN [cronjob-manifest] ${name} -> ${digest} (namespace ${ops_ns})"
    [ -n "${declared}" ] && echo "DRY-RUN [prerequisites] ${name} requires: ${declared} (not checked without a cluster)"
    [ -n "${supports}" ] && echo "DRY-RUN [support-manifests] ${name} applies first: ${supports}"
    for support in ${supports}; do
      [ -f "${REPO_ROOT}/${support}" ] || FAILURES+=("${name}: support manifest ${support} is missing from the checkout")
    done
    rm -f "${rendered}"; DEPLOYED+=("${name}"); continue
  fi
  missing=""
  for pre in ${declared}; do
    kubectl -n "${ops_ns}" get "${pre%%/*}" "${pre#*/}" >/dev/null 2>&1 || missing="${missing}${missing:+ }${pre}"
  done
  if [ -n "${missing}" ]; then
    echo "    HELD ${name}: prerequisite(s) not provisioned in ${ops_ns}: ${missing}"
    echo "::warning title=Deploy held — ${name}::${name} is HELD (namespace ${ops_ns}): ${missing} not found. Provision them per infra/backup/restore-verify-cronjob.yaml and re-run the deploy — the CronJob applies on the next run. Every other component still deploys."
    HELD+=("${name} (missing ${missing})")
    HELD_NAMES+=("${name}"); HELD_MISSING+=("${missing}")
    rm -f "${rendered}"; continue
  fi
  support_failed=0
  for support in $(jq -r --arg n "${name}" '.components[] | select(.name==$n) | (.supportManifests // [])[]' "${COMPONENTS_JSON}"); do
    case "${support}" in
      infra/*.yaml|infra/*.yml) : ;;
      *) FAILURES+=("${name}: support manifest '${support}' is not a committed infra/*.yaml path"); support_failed=1; break ;;
    esac
    if [ ! -f "${REPO_ROOT}/${support}" ]; then
      FAILURES+=("${name}: support manifest ${support} is missing from the checkout"); support_failed=1; break
    fi
    echo ">>> cronjob-manifest support apply ${name}: ${support} (namespace ${ops_ns})"
    if ! kubectl apply -n "${ops_ns}" -f "${REPO_ROOT}/${support}"; then
      FAILURES+=("${name}: kubectl apply of support manifest ${support} failed"); support_failed=1; break
    fi
  done
  if [ "${support_failed}" -ne 0 ]; then rm -f "${rendered}"; continue; fi
  echo ">>> cronjob-manifest apply ${name} (${digest}, namespace ${ops_ns})"
  if ! kubectl apply -n "${ops_ns}" -f "${rendered}"; then
    FAILURES+=("${name}: kubectl apply of the rendered CronJob failed")
    rm -f "${rendered}"; continue
  fi
  rm -f "${rendered}"
  DEPLOYED+=("${name}")
done

# --- requested-but-missing check (e.g. --only listed an absent component) ----
# --only entries may be component NAMES or KINDS (mirroring the selection loop
# above): an entry counts as found if any manifest component matches it by
# either. A typo'd name — or a kind with zero manifest components — still fails.
if [ -n "${ONLY}" ]; then
  for c in "${!WANT[@]}"; do
    found=0
    for n in "${IMAGE_NAMES[@]}" "${OPS_NAMES[@]}"; do
      if [ "${n}" = "${c}" ] || [ "$(comp_field "${n}" '.kind')" = "${c}" ]; then
        found=1; break
      fi
    done
    [ "${found}" -eq 0 ] && FAILURES+=("${c}: requested via --only but absent from manifest")
  done
fi

# --- machine-readable deploy report (P01) -----------------------------------
# DEPLOY_REPORT=<path> records what THIS run actually installed, skipped and
# HELD, bound to the manifest bytes (sha256) and commit. The production
# post-rollout verdict (scripts/ci/verify-candidate-evidence.mjs) reads it: a
# HELD component was NOT installed, so a release that held it can never be
# certified as a full production GO. Written on success AND failure.
json_array() {
  if [ "$#" -eq 0 ]; then echo '[]'; else printf '%s\n' "$@" | jq -R . | jq -sc .; fi
}
write_deploy_report() {
  [ -n "${DEPLOY_REPORT:-}" ] || return 0
  local ok=true dry=false held_json='[]' i
  if [ "${#FAILURES[@]}" -gt 0 ] || { [ "${#DEPLOYED[@]}" -eq 0 ] && [ "${#SKIPPED[@]}" -eq 0 ]; }; then ok=false; fi
  [ "${DRY_RUN}" -eq 1 ] && dry=true
  if [ "${#HELD_NAMES[@]}" -gt 0 ]; then
    held_json="$(for i in "${!HELD_NAMES[@]}"; do
      jq -nc --arg n "${HELD_NAMES[$i]}" --arg m "${HELD_MISSING[$i]}" '{name: $n, missing: $m}'
    done | jq -sc .)"
  fi
  mkdir -p "$(dirname "${DEPLOY_REPORT}")"
  jq -n \
    --arg env "${ENVIRONMENT}" \
    --arg ns "${NAMESPACE}" \
    --arg commit "$(jq -r '.commit // ""' "${MANIFEST}")" \
    --arg msha "$(sha256sum "${MANIFEST}" | cut -d' ' -f1)" \
    --argjson ok "${ok}" \
    --argjson dry "${dry}" \
    --argjson deployed "$(json_array "${DEPLOYED[@]}")" \
    --argjson skipped "$(json_array "${SKIPPED[@]}")" \
    --argjson held "${held_json}" \
    --argjson failures "$(json_array "${FAILURES[@]}")" \
    '{schema: "aivo.deploy-report/v1", environment: $env, namespace: $ns, commit: $commit,
      manifestSha256: $msha, dryRun: $dry, ok: $ok, deployed: $deployed, skipped: $skipped,
      held: $held, failures: $failures, generatedAt: (now | todate)}' > "${DEPLOY_REPORT}"
  echo "deploy report: ${DEPLOY_REPORT} (ok=${ok}, held=${#HELD_NAMES[@]})"
}

echo
echo "==================== deploy summary (${ENVIRONMENT}) ===================="
echo "deployed: ${DEPLOYED[*]:-<none>}"
echo "skipped:  ${SKIPPED[*]:-<none>}"
echo "held:     ${HELD[*]:-<none>}"
write_deploy_report
if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo "FAILURES:" >&2
  for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
if [ "${#DEPLOYED[@]}" -eq 0 ] && [ "${#SKIPPED[@]}" -eq 0 ]; then
  die "nothing was deployed"
fi
if [ "${#HELD[@]}" -gt 0 ]; then
  echo "OK: all deployable components deployed and healthy; ${#HELD[@]} HELD on missing operator prerequisites (see warnings above)."
else
  echo "OK: all requested components deployed and healthy."
fi
