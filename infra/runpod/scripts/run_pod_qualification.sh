#!/usr/bin/env bash
# =============================================================================
# run_pod_qualification.sh — RunPod training-Pod qualification (CC-02)
# -----------------------------------------------------------------------------
# Runs the RUNPOD_POD_QUALIFICATION_CHECKLIST sections §2–§10 IN ORDER, one
# step record each, and writes the redacted evidence bundle. Any step that
# returns FAIL halts the run (the summary records where). BLOCKED_REAL_ENV
# and HOLD are recorded and the run continues, so the bundle always shows
# the true state of every gate.
#
# Guarantees:
#   * refuses to run under shell tracing (set -x) — a traced shell echoes
#     secret values into logs;
#   * never prints an environment VALUE; step tools print names/presence only;
#   * raw control-plane records go to AIVO_PRIVATE_EVIDENCE_DIR (must be
#     OUTSIDE the repository); only redacted records land in --out;
#   * a local rehearsal (no Pod) can never produce PASS for a Pod gate.
#
# Usage (on the Pod, from the checked-out repository):
#   export AIVO_RUNPOD_API_KEY=…  AIVO_POD_ID=…  AIVO_PRIVATE_EVIDENCE_DIR=/workspace/private-evidence
#   bash infra/runpod/scripts/run_pod_qualification.sh \
#       --out docs/aivo-model-program/evidence/cc-02 \
#       --snapshot-config /models/current \
#       --checkpoint-dir /workspace/checkpoints \
#       [--steps control-plane,probe,storage,image,repo-tests,capacity,dry-run,smoke,recovery,security,cost] \
#       [--phase pre-restart|post-restart] [--host-role pod|local-rehearsal]
#       [--image-ref <repository>@sha256:<digest>]   # REQUIRED digest-pinned on a Pod (exit 4 otherwise)
#       [--base-sha <audited base SHA>]   # defaults to git HEAD; the summary records both
#       [--repo-tests-only truth-gate,pytest,ruff,mypy] [--repo-tests-skip-reason "<why the rest were not run>"]
#       [--billing-export <runpod-billing-export.json>]   # §10: the operator's billing export for the Pod's lifetime
#       [--egress-posture <signed-record.json>]   # §9c: the SIGNED operator egress-posture record (kept OUTSIDE the repo;
#                                                 # the committed infra/k8s/model-serving/egress-posture.json stays unaccepted)
#
# Exit: 0 PASS · 1 FAIL (halted) · 2 BLOCKED_REAL_ENV · 3 HOLD · 4 refused.
# =============================================================================
set -euo pipefail

# --- refuse shell tracing ----------------------------------------------------
case "$-" in
  *x*) printf 'refused: shell tracing (set -x) is enabled; secrets would be echoed\n' >&2; exit 4 ;;
esac
if [[ "${SHELLOPTS:-}" == *xtrace* ]] || [[ -n "${BASH_XTRACEFD:-}" ]]; then
  printf 'refused: shell tracing is enabled in the environment\n' >&2
  exit 4
fi
export SHELLOPTS
umask 077

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../../.." >/dev/null 2>&1 && pwd)"
cd "${REPO_ROOT}"

OUT="docs/aivo-model-program/evidence/cc-02"
CONFIG="infra/runpod/deployments/aivo-ali-training-a100.json"
SNAPSHOT_CONFIG="ml/tests/fixtures/probe-snapshot-config.json"
CHECKPOINT_DIR="${AIVO_CHECKPOINT_DIR:-/workspace/checkpoints}"
IMAGE_REF="${AIVO_TRAINING_IMAGE_REF:-ghcr.io/artpromedia/aivo-ali-training}"
STEPS="control-plane,probe,storage,image,repo-tests,capacity,dry-run,smoke,recovery,security,cost"
PHASE="pre-restart"
HOST_ROLE=""
LOCAL_STORE_ROOT=""
BASE_SHA_ARG=""
DRY_RUN_ARGS=()
REPO_TESTS_ONLY=""
REPO_TESTS_SKIP_REASON=""
BILLING_EXPORT=""
EGRESS_POSTURE=""
PY="${PYTHON:-python3}"

while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT="$2"; shift 2 ;;
    --config) CONFIG="$2"; shift 2 ;;
    --snapshot-config) SNAPSHOT_CONFIG="$2"; shift 2 ;;
    --checkpoint-dir) CHECKPOINT_DIR="$2"; shift 2 ;;
    --image-ref) IMAGE_REF="$2"; shift 2 ;;
    --steps) STEPS="$2"; shift 2 ;;
    --phase) PHASE="$2"; shift 2 ;;
    --host-role) HOST_ROLE="$2"; shift 2 ;;
    --local-store-root) LOCAL_STORE_ROOT="$2"; shift 2 ;;
    --base-sha) BASE_SHA_ARG="$2"; shift 2 ;;
    --snapshot) DRY_RUN_ARGS+=(--snapshot "$2"); shift 2 ;;
    --snapshot-doc) DRY_RUN_ARGS+=(--snapshot-doc "$2"); shift 2 ;;
    --dataset-receipt) DRY_RUN_ARGS+=(--dataset-receipt "$2"); shift 2 ;;
    --repo-tests-only) REPO_TESTS_ONLY="$2"; shift 2 ;;
    --repo-tests-skip-reason) REPO_TESTS_SKIP_REASON="$2"; shift 2 ;;
    --billing-export) BILLING_EXPORT="$2"; shift 2 ;;
    --egress-posture) EGRESS_POSTURE="$2"; shift 2 ;;
    -h|--help) sed -n '2,33p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) printf 'unknown argument: %s\n' "$1" >&2; exit 4 ;;
  esac
done

if [ -z "${HOST_ROLE}" ]; then
  if [ -n "${RUNPOD_POD_ID:-}" ] || [ -n "${AIVO_POD_ID:-}" ]; then HOST_ROLE="pod"; else HOST_ROLE="local-rehearsal"; fi
fi
case "${PHASE}" in pre-restart|post-restart) ;; *) printf 'unknown --phase %s\n' "${PHASE}" >&2; exit 4 ;; esac

# On a Pod the image gate is fail-closed on the REFERENCE: only
# <repository>@sha256:<64 hex> can be compared with what the Pod runs. A
# bare repository (the local-rehearsal default) or a tag is refused here
# rather than resolved to whatever the registry serves today.
case ",${STEPS}," in
  *",image,"*)
    if [ "${HOST_ROLE}" = "pod" ] && ! [[ "${IMAGE_REF}" =~ @sha256:[0-9a-f]{64}$ ]]; then
      printf 'refused: on a Pod --image-ref must be digest-pinned (<repository>@sha256:<64 hex>); got a mutable reference\n' >&2
      exit 4
    fi ;;
esac

mkdir -p "${OUT}"
STARTED_AT="$(date -u +'%Y-%m-%dT%H:%M:%SZ')"
RUN_HEAD_SHA="$(git rev-parse HEAD 2>/dev/null || printf unknown)"
BASE_SHA="${BASE_SHA_ARG:-${RUN_HEAD_SHA}}"
STEPS_DIR="${SCRIPT_DIR}"
HALTED=""

printf '== RunPod Pod qualification  base=%s  head=%s  host-role=%s  phase=%s  out=%s\n' "${BASE_SHA}" "${RUN_HEAD_SHA}" "${HOST_ROLE}" "${PHASE}" "${OUT}"
printf '== steps: %s\n' "${STEPS}"

selected() { case ",${STEPS}," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }

status_of_rc() {
  case "$1" in
    0) printf PASS ;; 1) printf FAIL ;; 2) printf BLOCKED_REAL_ENV ;; 3) printf HOLD ;; 4) printf REFUSED ;; *) printf FAIL ;;
  esac
}

# run_step <name> <command...>: records status; FAIL or REFUSED halts.
run_step() {
  local name="$1"; shift
  if ! selected "${name}"; then
    printf -- '-- %-14s skipped (not selected; recorded as HOLD in the summary)\n' "${name}"
    return 0
  fi
  local rc=0
  set +e
  "$@" >"${OUT}/.${name}.log" 2>&1
  rc=$?
  set -e
  local status
  status="$(status_of_rc "${rc}")"
  printf -- '-- %-14s %s\n' "${name}" "${status}"
  if [ "${status}" = "FAIL" ] || [ "${status}" = "REFUSED" ]; then
    HALTED="${name}"
    tail -n 5 "${OUT}/.${name}.log" >&2 || true
    write_summary
    printf 'halted: step %s returned %s; refusing to proceed\n' "${name}" "${status}" >&2
    exit 1
  fi
}

write_summary() {
  "${PY}" "${STEPS_DIR}/qualification_steps.py" summary \
    --evidence-dir "${OUT}" --host-role "${HOST_ROLE}" --base-sha "${BASE_SHA}" \
    --run-head-sha "${RUN_HEAD_SHA}" --started-at "${STARTED_AT}" --halted-at "${HALTED}" \
    >"${OUT}/.summary.log" 2>&1 || true
  rm -f "${OUT}"/.*.log
}

# §2 control plane -----------------------------------------------------------
run_step control-plane "${PY}" "${STEPS_DIR}/qualification_steps.py" control-plane \
  --config "${CONFIG}" --out "${OUT}/runpod-pod-qualification.redacted.json" --host-role "${HOST_ROLE}"

# §3 safe on-Pod probe --------------------------------------------------------
run_step probe "${PY}" "${STEPS_DIR}/qualify_pod.py" \
  --out "${OUT}/environment-probe.redacted.json" --host-role "${HOST_ROLE}"

# §4 storage persistence --------------------------------------------------------
STORAGE_PHASE="all"
if [ "${PHASE}" = "post-restart" ]; then STORAGE_PHASE="post-restart"; fi
STORAGE_ARGS=(--phase "${STORAGE_PHASE}" --checkpoint-dir "${CHECKPOINT_DIR}" \
  --out "${OUT}/storage-persistence.json" --host-role "${HOST_ROLE}")
if [ -n "${LOCAL_STORE_ROOT}" ]; then STORAGE_ARGS+=(--local-store-root "${LOCAL_STORE_ROOT}"); fi
# On a Pod the template pins the approved store; the round trip must target it,
# not the default AWS bucket (scheme-less host per the no-URL template gate).
if [ -z "${LOCAL_STORE_ROOT}" ] && [ -n "${AIVO_OBJECT_STORE_BUCKET:-}" ]; then
  STORAGE_ARGS+=(--bucket "${AIVO_OBJECT_STORE_BUCKET}")
  if [ -n "${AIVO_OBJECT_STORE_ENDPOINT_HOST:-}" ]; then
    STORAGE_ARGS+=(--endpoint-url "https://${AIVO_OBJECT_STORE_ENDPOINT_HOST}")
  fi
fi
run_step storage "${PY}" "${STEPS_DIR}/storage_persistence_test.py" "${STORAGE_ARGS[@]}"

# §5 image supply chain -------------------------------------------------------
run_step image "${PY}" "${STEPS_DIR}/resolve_image_digest.py" \
  --ref "${IMAGE_REF}" --out "${OUT}/image-supply-chain.json" --host-role "${HOST_ROLE}" \
  --pod-record "${OUT}/runpod-pod-qualification.redacted.json"

# §6 repository verification ---------------------------------------------------
REPO_ARGS=(repo-tests --out "${OUT}/repository-verification.json" --host-role "${HOST_ROLE}")
if [ -n "${REPO_TESTS_ONLY}" ]; then REPO_ARGS+=(--only "${REPO_TESTS_ONLY}"); fi
if [ -n "${REPO_TESTS_SKIP_REASON}" ]; then REPO_ARGS+=(--skip-reason "${REPO_TESTS_SKIP_REASON}"); fi
run_step repo-tests "${PY}" "${STEPS_DIR}/qualification_steps.py" "${REPO_ARGS[@]}"

# §7 capacity + QLoRA dry run -------------------------------------------------
run_step capacity "${PY}" "${STEPS_DIR}/qualification_steps.py" capacity \
  --snapshot-config "${SNAPSHOT_CONFIG}" --out "${OUT}/capacity-probe.json" --host-role "${HOST_ROLE}"
run_step dry-run "${PY}" "${STEPS_DIR}/qualification_steps.py" dry-run \
  --out "${OUT}/qlora-dry-run-receipt.json" --host-role "${HOST_ROLE}" "${DRY_RUN_ARGS[@]}"

# §8 smoke campaign + recovery ------------------------------------------------
run_step smoke "${PY}" "${STEPS_DIR}/qualification_steps.py" smoke \
  --out "${OUT}/smoke-campaign-receipt.json" --host-role "${HOST_ROLE}" "${DRY_RUN_ARGS[@]}"
run_step recovery "${PY}" "${STEPS_DIR}/qualification_steps.py" recovery \
  --evidence-dir "${OUT}" --checkpoint-dir "${CHECKPOINT_DIR}" --out "${OUT}/recovery-test.json" --host-role "${HOST_ROLE}"

# §9 security / identity + §10 cost -------------------------------------------
SECURITY_ARGS=(--config "${CONFIG}" --evidence-dir "${OUT}" --out "${OUT}/security-identity-checks.json" --host-role "${HOST_ROLE}")
# The SIGNED operator egress-posture record lives OUTSIDE the repository
# (the committed record stays the unaccepted skeleton); pass it here.
if [ -n "${EGRESS_POSTURE}" ]; then SECURITY_ARGS+=(--egress-posture "${EGRESS_POSTURE}"); fi
run_step security "${PY}" "${STEPS_DIR}/qualification_steps.py" security "${SECURITY_ARGS[@]}"
COST_ARGS=(cost --config "${CONFIG}" --evidence-dir "${OUT}" --out "${OUT}/cost-lifecycle-evidence.json" --host-role "${HOST_ROLE}")
if [ -n "${BILLING_EXPORT}" ]; then COST_ARGS+=(--billing-export "${BILLING_EXPORT}"); fi
run_step cost "${PY}" "${STEPS_DIR}/qualification_steps.py" "${COST_ARGS[@]}"

# §12 decision ------------------------------------------------------------------
write_summary
DECISION="$("${PY}" -c "import json,sys; print(json.load(open(sys.argv[1]))['decision'])" "${OUT}/qualification-summary.json")"
printf '== decision: %s  (summary: %s/qualification-summary.json, checklist: %s/security-cost-checklist.md)\n' "${DECISION}" "${OUT}" "${OUT}"
case "${DECISION}" in
  PASS) exit 0 ;; FAIL) exit 1 ;; BLOCKED_REAL_ENV) exit 2 ;; *) exit 3 ;;
esac
