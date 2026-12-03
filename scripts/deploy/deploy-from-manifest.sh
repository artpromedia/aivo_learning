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
# The ExternalSecret each Helm release's chart RENDERED, recorded by
# reconcile_external_secret (object name, target Secret, declared and required
# key names) and read back by diagnose_service when an upgrade or rollout
# fails later. Names are always the rendered object's own — a release that
# renders no ExternalSecret has no entry, and nothing is ever derived from a
# `<release>` / `<release>-external` naming convention.
declare -A ES_NAME_OF=() ES_TARGET_OF=() ES_KEYS_OF=() ES_REQUIRED_OF=()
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
  local stale_handler="tcpSocket" p handler
  [ "${USE_TCP_PROBES}" = "true" ] && stale_handler="httpGet"
  if kubectl -n "${NAMESPACE}" get deployment "${k8s}" >/dev/null 2>&1; then
    for p in livenessProbe readinessProbe startupProbe; do
      # Captured, then tested: piped into `grep -q .`, kubectl could be cut
      # off after its first line and pipefail would read that as "no handler".
      if handler="$(kubectl -n "${NAMESPACE}" get deployment "${k8s}" \
           -o "jsonpath={.spec.template.spec.containers[0].${p}.${stale_handler}}" 2>/dev/null)" \
         && [ -n "${handler}" ]; then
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

# -----------------------------------------------------------------------------
# reconcile_external_secret: materialise a release's ExternalSecret-backed
# Secret BEFORE its pods exist.
#
# The chart renders the per-release ExternalSecret (`<release>`, target Secret
# `<release>-external`) and the Deployment that requires that Secret through a
# non-optional envFrom in ONE `helm upgrade --install`. Nothing orders them:
# the pods are created at once and sit in CreateContainerConfigError until ESO
# has synced. When ESO cannot sync — a remoteRef that is not in the store, a
# store that is not Ready, denied provider access — they sit there for the
# whole HELM_TIMEOUT and the deploy fails with a kubelet event
# (`secret "<release>-external" not found`) that names the symptom and none of
# the cause. On a first install the cleanup then removes the release, and the
# ExternalSecret whose status held the cause goes with it (Deploy — Production
# run 42948332090, model-serving-svc). The fleet-wide secret preflight does not
# look at per-release targets.
#
# So, before the upgrade:
#   1. render exactly the ExternalSecret this release's chart + values produce
#      (`helm template --show-only`; the SAME values and --set flags the upgrade
#      uses) and apply it. It carries Helm's ownership label/annotations, so
#      the upgrade ADOPTS it: Helm stays the one lifecycle owner, and applying
#      it again on every deploy is a no-op once the release owns it.
#   2. wait until ESO reports Ready for the spec that was just applied (its
#      syncedResourceVersion names the object's current generation — a Ready
#      left over from an older spec does not count) …
#   3. … and the target Secret carries EVERY key the spec declares, non-empty.
#      Only key NAMES are ever read out of the Secret; values are never printed,
#      logged or stored.
# Anything else fails THIS component before a single pod is started, with the
# ExternalSecret's own condition and the store's readiness in the log. The
# applied ExternalSecret is left in place: it is inert without the release, it
# is what an operator needs to look at, and the next deploy re-applies it.
#
# Covers: a missing remoteRef / denied provider access (ESO condition message
# names the key path), a store that is not Ready, stale reconciliation (one
# forced refresh when ESO says Ready but a declared key is absent or empty —
# e.g. the spec gained a key, or a credential was rotated to an empty value —
# or when ESO reports SecretSyncedError: the error may predate a fix the
# operator has just made in the store, and nothing else in an unchanged
# deploy prompts ESO to try again before the fail-fast window closes),
# timeout, repeated installs and upgrades (idempotent), and rollback (the
# release's previous spec is re-applied by the next deploy of that manifest).
# A release whose chart renders no ExternalSecret is a no-op.
# -----------------------------------------------------------------------------
EXTERNAL_SECRET_TIMEOUT="${EXTERNAL_SECRET_TIMEOUT:-180}"              # seconds
EXTERNAL_SECRET_POLL_SECONDS="${EXTERNAL_SECRET_POLL_SECONDS:-5}"
# Fail fast on a SecretSyncedError that PERSISTS this long after ESO was asked
# to sync again (one forced refresh, below) — not on the first sight of an
# error condition that may be stale.
EXTERNAL_SECRET_ERROR_TIMEOUT="${EXTERNAL_SECRET_ERROR_TIMEOUT:-20}"

# Key NAMES only: jq emits names; no value leaves these pipelines.
#   absent  — a declared key the Secret does not carry at all;
#   empty   — carried, zero-length. Blocking for a REQUIRED key; for
#             any other key it is reported and left to the service
#             (an optional integration may legitimately be unset).
#
# Only a Secret the API returned IN FULL is inspected. A read that failed, or
# an answer that is not a Secret object (a truncated response), is never taken
# for "every key present" — and it is not reported as "does not exist" either:
# absence is only what the API itself says is absent (NotFound). Anything else
# (the API not answering, access denied) sets SECRET_UNREADABLE and leaves the
# Secret's existence unknown. Both cases keep SECRET_EXISTS=0, so the caller's
# gate stays closed.
inspect_secret_keys() { # target keys_json required_json
  local t="$1" kjson="$2" rjson="$3"
  local sj absent empty_req empty_opt why
  SECRET_UNREADABLE=0
  if ! sj="$(kubectl -n "${NAMESPACE}" get secret "${t}" -o json 2>/dev/null)" \
     || ! jq -e 'type == "object"' <<<"${sj}" >/dev/null 2>&1; then
    SECRET_EXISTS=0
    SECRET_EMPTY_OPT=""
    why="$(kubectl -n "${NAMESPACE}" get secret "${t}" -o name 2>&1 >/dev/null || true)"
    case "${why}" in
      *NotFound*|*"not found"*) SECRET_MISSING="<secret/${t} does not exist>" ;;
      *) SECRET_UNREADABLE=1; SECRET_MISSING="<secret/${t} could not be read>" ;;
    esac
    return 0
  fi
  SECRET_EXISTS=1
  absent="$(jq -r --argjson keys "${kjson}" '. as $s | $keys[] as $k | select((($s.data // {}) | has($k)) | not) | $k' <<<"${sj}" 2>/dev/null | tr '\n' ' ' || true)"
  empty_req="$(jq -r --argjson keys "${rjson}" '. as $s | $keys[] | select((($s.data // {})[.] // "x") | length == 0)' <<<"${sj}" 2>/dev/null | tr '\n' ' ' || true)"
  empty_opt="$(jq -r --argjson keys "${kjson}" --argjson req "${rjson}" '. as $s | ($keys - $req)[] | select((($s.data // {})[.] // "x") | length == 0)' <<<"${sj}" 2>/dev/null | tr '\n' ' ' || true)"
  SECRET_MISSING="${absent}${empty_req}"
  SECRET_EMPTY_OPT="${empty_opt}"
}

# The newest Warning / UpdateFailed events of one ExternalSecret: reason and
# message only (ESO's messages name key paths and properties, never values).
# Fail-soft: prints nothing when there are none or they cannot be read.
print_external_secret_events() { # es_name max_events
  local es_name="$1" max="${2:-3}" es_events=""
  es_events="$(kubectl -n "${NAMESPACE}" get events \
    --field-selector "involvedObject.kind=ExternalSecret,involvedObject.name=${es_name}" \
    -o json 2>/dev/null \
    | jq -r --argjson max "${max}" '[.items[]? | select((.type // "") == "Warning" or (.reason // "") == "UpdateFailed")] | .[-$max:][] | "      \(.reason // "Event"): \(.message // "")"' 2>/dev/null || true)"
  if [ -n "${es_events}" ]; then
    echo "    recent ExternalSecret events:"
    printf '%s\n' "${es_events}"
  fi
  return 0
}

# diagnose_external_secret: the sync status of the ExternalSecret a release's
# chart rendered, for a failure AFTER the pre-start reconcile passed (the
# credential can still go wrong later: a key rotated to empty, the Secret
# removed, ESO losing provider access mid-rollout). A pod stuck on
# `secret "<target>" not found` is only the symptom; the ExternalSecret's
# conditions and events say why. Prints conditions, recent events, and
# whether the target Secret exists and which declared keys it lacks — key
# NAMES and reasons only, never a value. The object and Secret names are the
# ones reconcile_external_secret read from the rendered chart; a release with
# no rendered ExternalSecret (and every kustomize component) is a no-op.
# Fail-soft like the rest of the diagnostics.
diagnose_external_secret() { # release name
  local name="$1" es target conds
  es="${ES_NAME_OF[${name}]:-}"
  target="${ES_TARGET_OF[${name}]:-}"
  { [ -n "${es}" ] && [ -n "${target}" ]; } || return 0
  echo "    --- externalsecret/${es} -> secret/${target} (sync status; names and reasons only) ---"
  conds="$(kubectl -n "${NAMESPACE}" get externalsecret "${es}" -o json 2>/dev/null \
    | jq -r '(.status.conditions // [])[] | "      \(.type)=\(.status) reason=\(.reason // "") message=\((.message // "")[0:500])"' 2>/dev/null || true)"
  if [ -n "${conds}" ]; then printf '%s\n' "${conds}"; else echo "      <externalsecret/${es} not readable, or it reports no conditions>"; fi
  print_external_secret_events "${es}" 5 || true
  local SECRET_EXISTS=0 SECRET_MISSING="" SECRET_EMPTY_OPT="" SECRET_UNREADABLE=0
  inspect_secret_keys "${target}" "${ES_KEYS_OF[${name}]:-[]}" "${ES_REQUIRED_OF[${name}]:-[]}" || true
  if [ "${SECRET_EXISTS}" -eq 1 ]; then
    echo "    secret/${target} exists; keys absent, or required and empty (names only): ${SECRET_MISSING:-<none>}"
  elif [ "${SECRET_UNREADABLE}" -eq 1 ]; then
    echo "    secret/${target} could not be read (the API did not answer, or access was denied) — whether it exists is unknown"
  else
    echo "    secret/${target} does NOT exist — externalsecret/${es} has not materialised it; add the missing key(s) to the secret store, then re-run the deploy."
  fi
  return 0
}

reconcile_external_secret() { # name <helm template args...>
  local name="$1"; shift
  local rendered es_name target store_kind store_name keys_json
  rendered="$(mktemp)"
  # --show-only fails when the template renders nothing (externalSecrets
  # disabled): nothing to reconcile. A genuine render error is reported by the
  # upgrade itself, with Helm's own message.
  if ! helm template "${name}" "${REPO_ROOT}/infra/helm/aivo-service" "$@" \
        --show-only templates/externalsecret.yaml > "${rendered}" 2>/dev/null \
     || ! grep -q '^kind: ExternalSecret' "${rendered}"; then
    rm -f "${rendered}"
    return 0
  fi

  # Names come from the rendered object itself, never from a convention.
  es_name="$(awk '/^metadata:/{m=1;next} m && /^  name:/{print $2; exit}' "${rendered}" | tr -d '"')"
  target="$(awk '/^  target:/{t=1;next} t && /^    name:/{print $2; exit}' "${rendered}" | tr -d '"')"
  store_kind="$(awk '/^  secretStoreRef:/{s=1;next} s && /^    kind:/{print $2; exit}' "${rendered}" | tr -d '"')"
  store_name="$(awk '/^  secretStoreRef:/{s=1;next} s && /^    name:/{print $2; exit}' "${rendered}" | tr -d '"')"
  keys_json="$(awk '/^[[:space:]]*- secretKey:/{print $3}' "${rendered}" | tr -d '"' | jq -R . | jq -cs .)"
  if [ -z "${es_name}" ] || [ -z "${target}" ] || [ "${keys_json}" = "[]" ]; then
    rm -f "${rendered}"
    FAILURES+=("${name}: rendered ExternalSecret could not be read (name/target/keys) — refusing to start pods on an unknown credential contract")
    return 1
  fi

  # Keys the component declares it cannot run without (components.json
  # `requiredSecretKeys`). A required key the rendered ExternalSecret does not
  # even project is a values defect — e.g. a per-release projection present
  # for one environment and forgotten for the other — and no amount of
  # waiting on ESO will fix it.
  local required_json unprojected
  required_json="$(jq -c --arg n "${name}" '[.components[] | select(.name==$n) | (.requiredSecretKeys // [])[]]' "${COMPONENTS_JSON}")"
  unprojected="$(jq -r --argjson keys "${keys_json}" '. - $keys | join(" ")' <<<"${required_json}")"
  if [ -n "${unprojected}" ]; then
    rm -f "${rendered}"
    FAILURES+=("${name}: required secret key(s) not projected by this environment's ExternalSecret: ${unprojected} — fix values-${ENVIRONMENT}-${name}.yaml; pods not started")
    return 1
  fi

  # Remembered for diagnose_service: if the upgrade or the rollout fails after
  # this reconcile passed, the same object's status is printed there.
  ES_NAME_OF["${name}"]="${es_name}"
  ES_TARGET_OF["${name}"]="${target}"
  ES_KEYS_OF["${name}"]="${keys_json}"
  ES_REQUIRED_OF["${name}"]="${required_json}"

  echo "    reconciling externalsecret/${es_name} -> secret/${target} ($(jq 'length' <<<"${keys_json}") keys) before starting pods"
  if ! kubectl -n "${NAMESPACE}" apply -f "${rendered}" >/dev/null; then
    rm -f "${rendered}"
    FAILURES+=("${name}: could not apply externalsecret/${es_name} — pods not started")
    return 1
  fi
  rm -f "${rendered}"
  # Helm adopts an existing object only when it carries the release's
  # ownership metadata. The chart's labels already say managed-by=Helm; the
  # release annotations are Helm's own and are added here.
  kubectl -n "${NAMESPACE}" label externalsecret "${es_name}" \
    app.kubernetes.io/managed-by=Helm --overwrite >/dev/null 2>&1 || true
  kubectl -n "${NAMESPACE}" annotate externalsecret "${es_name}" \
    "meta.helm.sh/release-name=${name}" "meta.helm.sh/release-namespace=${NAMESPACE}" --overwrite >/dev/null 2>&1 || true

  local started="${SECONDS}" deadline=$((SECONDS + EXTERNAL_SECRET_TIMEOUT)) forced=0 err_since=""
  local es_json ready gen synced missing="" reason="" message=""
  local SECRET_EXISTS=0 SECRET_MISSING="" SECRET_EMPTY_OPT="" SECRET_UNREADABLE=0
  while :; do
    es_json="$(kubectl -n "${NAMESPACE}" get externalsecret "${es_name}" -o json 2>/dev/null || true)"
    ready="$(jq -r '[(.status.conditions // [])[] | select(.type=="Ready")][0].status // "Unknown"' <<<"${es_json:-{\}}" 2>/dev/null || echo Unknown)"
    reason="$(jq -r '[(.status.conditions // [])[] | select(.type=="Ready")][0].reason // ""' <<<"${es_json:-{\}}" 2>/dev/null || true)"
    message="$(jq -r '[(.status.conditions // [])[] | select(.type=="Ready")][0].message // ""' <<<"${es_json:-{\}}" 2>/dev/null || true)"
    gen="$(jq -r '.metadata.generation // ""' <<<"${es_json:-{\}}" 2>/dev/null || true)"
    synced="$(jq -r '.status.syncedResourceVersion // ""' <<<"${es_json:-{\}}" 2>/dev/null || true)"
    # Ready must describe the spec that is applied NOW: ESO stamps the
    # generation it synced as the prefix of syncedResourceVersion.
    if [ "${ready}" = "True" ] && { [ -z "${synced}" ] || [ -z "${gen}" ] || [ "${synced%%-*}" = "${gen}" ]; }; then
      err_since=""
      inspect_secret_keys "${target}" "${keys_json}" "${required_json}"
      missing="${SECRET_MISSING}"
      if [ "${SECRET_EXISTS}" -eq 1 ] && [ -z "${missing// /}" ]; then
        [ -n "${SECRET_EMPTY_OPT// /}" ] && echo "::warning title=Empty secret keys — ${name}::secret/${target} carries EMPTY values for: ${SECRET_EMPTY_OPT}(not declared required for ${name}; names only)"
        echo "    externalsecret/${es_name} Ready for the applied spec; secret/${target} carries every declared key"
        return 0
      fi
      if [ "${forced}" -eq 0 ]; then
        # ESO believes it is in sync but the Secret disagrees: ask for one
        # immediate refresh instead of waiting out refreshInterval.
        kubectl -n "${NAMESPACE}" annotate externalsecret "${es_name}" "force-sync=$(date +%s)" --overwrite >/dev/null 2>&1 || true
        forced=1
      fi
    elif [ "${ready}" = "False" ] && [ "${reason}" = "SecretSyncedError" ]; then
      if [ -z "${err_since}" ]; then
        # The error condition may be stale: applying an unchanged spec does
        # not make ESO retry, so a key the operator has just added to the
        # store would still read as missing until ESO's own next attempt —
        # later than the fail-fast window. Ask for ONE immediate re-sync
        # (the same refresh the Ready=True branch uses; never more than one
        # per reconcile), and only then start counting.
        if [ "${forced}" -eq 0 ]; then
          echo "    externalsecret/${es_name} reports SecretSyncedError — forcing one re-sync before giving up (errorTimeout=${EXTERNAL_SECRET_ERROR_TIMEOUT}s)"
          kubectl -n "${NAMESPACE}" annotate externalsecret "${es_name}" "force-sync=$(date +%s)" --overwrite >/dev/null 2>&1 || true
          forced=1
        fi
        err_since="${SECONDS}"
      elif [ $((SECONDS - err_since)) -ge "${EXTERNAL_SECRET_ERROR_TIMEOUT}" ]; then
        break
      fi
    else
      err_since=""
    fi
    [ "${SECONDS}" -ge "${deadline}" ] && break
    sleep "${EXTERNAL_SECRET_POLL_SECONDS}"
  done

  # Always inspect the live Secret before logging diagnostics (even when
  # Ready=False) so missing/empty key names are accurate rather than "<none>".
  inspect_secret_keys "${target}" "${keys_json}" "${required_json}"
  missing="${SECRET_MISSING}"

  local elapsed=$((SECONDS - started))
  echo "    --- externalsecret/${es_name} did not produce secret/${target} after ${elapsed}s (timeout=${EXTERNAL_SECRET_TIMEOUT}s, errorTimeout=${EXTERNAL_SECRET_ERROR_TIMEOUT}s) ---"
  echo "    Ready=${ready} reason=${reason:-<none>}"
  [ -n "${message}" ] && echo "    message: ${message}"
  [ "${forced}" -eq 1 ] && echo "    one re-sync was forced during this wait; the state above is what ESO reported after it"
  if [ "${SECRET_EXISTS}" -eq 1 ]; then
    echo "    secret/${target} exists; keys absent, or required and empty (names only): ${missing:-<none>}"
  elif [ "${SECRET_UNREADABLE}" -eq 1 ]; then
    echo "    secret/${target} could not be read (the API did not answer, or access was denied) — whether it exists is unknown"
  else
    echo "    secret/${target} does not exist"
  fi
  print_external_secret_events "${es_name}" 3
  if [ -n "${store_name}" ]; then
    echo "    store ${store_kind:-ClusterSecretStore}/${store_name} conditions:"
    kubectl -n "${NAMESPACE}" get "${store_kind:-ClusterSecretStore}" "${store_name}" -o json 2>/dev/null \
      | jq -r '(.status.conditions // [])[] | "      \(.type)=\(.status) \(.reason // "") \(.message // "")"' 2>/dev/null \
      || echo "      <store not readable>"
  fi
  echo "    --- end externalsecret diagnostics: ${name} ---"
  FAILURES+=("${name}: externalsecret/${es_name} not synced (Ready=${ready}${reason:+, ${reason}}) — secret/${target} incomplete; pods not started")
  return 1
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
  # Credentials first: the release's ExternalSecret must have produced its
  # Secret, complete, before the upgrade creates pods that require it.
  local tmpl_args=(-f "${values}")
  [ -f "${svc_values}" ] && tmpl_args+=(-f "${svc_values}")
  tmpl_args+=(--set "serviceName=${name}" --set "image.repository=${repo}" --set "image.digest=${digest}" -n "${NAMESPACE}")
  reconcile_external_secret "${name}" "${tmpl_args[@]}" || return 1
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
# pods still exist — pod table, describe tail (events), container logs
# (current + previous), and the sync status of the release's ExternalSecret
# (diagnose_external_secret). This is what turned the week-long web-learner
# failure from "timed out waiting for the condition" into "relation learners
# already exists". Fail-soft: diagnostics must never abort the deploy loop.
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
  diagnose_external_secret "${name}" || true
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
