#!/usr/bin/env bash
# CC-02 qualification bootstrap — unattended two-phase driver for the training
# pod. Runs as the pod's CMD (the image entrypoint execs it). Phase is derived
# from the volume, so ONE pod definition drives both phases across the restart
# the storage step requires: first boot runs --phase pre-restart and leaves a
# marker; the operator stops and starts the pod; the second boot sees the
# marker and runs --phase post-restart. Every exit path self-stops the pod.
#
# Expects on the network volume (staged by the operator over the S3 API):
#   /workspace/ops/cc02-bootstrap.sh                this file
#   /workspace/ops/repository/<sha256>.tar.gz       git-archive of the commit
#                                                   under qualification
#                                                   (upload_repository.py)
# Platform-injected: RUNPOD_POD_ID, RUNPOD_API_KEY (pod-scoped), the template's
# secret refs (object-store keys + AIVO_TRAINING_RECEIPT_KEY_V<N>).
set -uo pipefail
umask 077

ARCHIVE_SHA256="${AIVO_REPO_ARCHIVE_SHA256:?set by the pod env: sha256 of the staged archive}"
BASE_SHA="${AIVO_QUALIFICATION_BASE_SHA:?set by the pod env: the audited base SHA}"
ARCHIVE="/workspace/ops/repository/${ARCHIVE_SHA256}.tar.gz"
Q=/workspace/qualification
LOG="$Q/bootstrap.log"
mkdir -p "$Q" /workspace/private-evidence /workspace/checkpoints /workspace/evidence
log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$LOG"; }

pod_control() {  # $1 = probe | stop — pod-scoped key over GraphQL (REST 403s it)
  python3 - "$1" <<'PY'
import json, os, sys, time, urllib.request

mode = sys.argv[1]
pod = os.environ.get("RUNPOD_POD_ID")
key = os.environ.get("RUNPOD_API_KEY")
print(f"pod-control {mode}: RUNPOD_POD_ID={'set' if pod else 'MISSING'} RUNPOD_API_KEY={'set' if key else 'MISSING'}")
if not (pod and key):
    raise SystemExit(2)

def gql(query):
    req = urllib.request.Request(
        "https://api.runpod.io/graphql",
        data=json.dumps({"query": query}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}",
                 "User-Agent": "aivo-cc02/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            doc = json.load(r)
            return None if doc.get("errors") else doc.get("data")
    except Exception as e:  # noqa: BLE001 — visibility over precision in a pod log
        print(f"gql: {type(e).__name__}: {e}")
        return None

if mode == "probe":
    data = gql('query{pod(input:{podId:"%s"}){id desiredStatus}}' % pod)
    ok = bool(data and (data.get("pod") or {}).get("id") == pod)
    print("pod-control probe:", "OK" if ok else "FAILED")
    raise SystemExit(0 if ok else 3)

for attempt in range(1, 6):
    data = gql('mutation{podStop(input:{podId:"%s"}){id desiredStatus}}' % pod)
    if data and (data.get("podStop") or {}).get("id") == pod:
        print("podStop: OK")
        raise SystemExit(0)
    print(f"self-stop attempt {attempt} failed; retrying")
    time.sleep(30 * attempt)
print("SELF-STOP FAILED — pod still billing; operator must stop it")
raise SystemExit(1)
PY
}

finish() {
  trap - EXIT
  log "finalising phase=$PHASE rc=${RC:-unset}"
  local out="/workspace/evidence/cc02-$PHASE-$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$out"
  cp -r "${OUT_DIR:-$REPO/docs/aivo-model-program/evidence/cc-02}/." "$out"/ 2>>"$LOG" || true
  ( cd /workspace/evidence && tar -czf "$out.tar.gz" "$(basename "$out")" \
      && sha256sum "$out.tar.gz" > "$out.tar.gz.sha256" ) || true
  log "evidence $(cat "$out.tar.gz.sha256" 2>/dev/null || echo MISSING)"
  # advance the phase ONLY on a clean pre-restart run
  [ "$PHASE" = "pre-restart" ] && [ "${RC:-1}" -eq 0 ] && touch "$Q/phase1-done"
  log "self-stop"
  pod_control stop >> "$LOG" 2>&1
  # the stop is asynchronous: block so the container does not exit and restart
  # before the platform tears it down
  for i in $(seq 1 30); do
    sleep 60
    [ $((i % 10)) -eq 0 ] && pod_control stop >> "$LOG" 2>&1
  done
}

PHASE=pre-restart
[ -f "$Q/phase1-done" ] && PHASE=post-restart
log "bootstrap start pod=${RUNPOD_POD_ID:-?} phase=$PHASE archive=$ARCHIVE_SHA256 base=$BASE_SHA"
nvidia-smi --query-gpu=name,memory.total --format=csv,noheader >> "$LOG" 2>&1 || true

# fail closed: no proven self-stop, no billable work
if ! pod_control probe >> "$LOG" 2>&1; then
  log "REFUSED: cannot prove self-stop; aborting"
  pod_control stop >> "$LOG" 2>&1
  exit 3
fi
trap finish EXIT

echo "$ARCHIVE_SHA256  $ARCHIVE" | sha256sum -c - >> "$LOG" 2>&1 || { RC=4; log "REFUSED: archive digest mismatch"; exit 4; }
REPO="$Q/repo-$ARCHIVE_SHA256"
if [ ! -d "$REPO/infra" ]; then
  mkdir -p "$REPO"
  tar -xzf "$ARCHIVE" -C "$REPO"
  log "archive extracted to $REPO"
fi
cd "$REPO"

export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$PATH"
# the control-plane step needs the official SDK; the training image ships without it
python3 -c "import runpod" 2>/dev/null || {
  log "installing runpod sdk (user-site)"
  pip install --user --no-input --quiet runpod >> "$LOG" 2>&1 || log "sdk install failed — control-plane will record BLOCKED_REAL_ENV"
}
# repo-tests runs pytest/ruff/mypy from the image python; the toolchain is
# operator-provided user-site (ml/requirements-dev.txt pins tokenizers to the
# image's transformers floor for exactly this install)
python3 -m pytest --version >/dev/null 2>&1 || {
  log "installing ml dev toolchain (user-site)"
  pip install --user --no-input --quiet -r ml/requirements-dev.txt >> "$LOG" 2>&1 || log "dev toolchain install failed — repo-tests will FAIL honestly"
}
# the truth and manifests gates are stdlib-node scripts; provide node user-side
# (python fetch: the image ships neither curl nor xz)
command -v node >/dev/null 2>&1 || {
  log "installing node (user-site)"
  NODE_V=v22.12.0
  python3 -c "import urllib.request; urllib.request.urlretrieve('https://nodejs.org/dist/${NODE_V}/node-${NODE_V}-linux-x64.tar.gz', '/tmp/node.tar.gz')" >> "$LOG" 2>&1 \
    && mkdir -p "$HOME/.local/node" \
    && tar -xzf /tmp/node.tar.gz -C "$HOME/.local/node" --strip-components=1 \
    && log "node $(node --version 2>/dev/null || echo install-failed)" \
    || log "node install failed — truth/manifests gates stay BLOCKED_REAL_ENV"
}

# the image step's registry confirmation needs a registry tool; crane is
# pinned by tarball digest like everything else the bootstrap fetches
command -v crane >/dev/null 2>&1 || {
  log "installing crane (user-site)"
  CRANE_V=v0.20.2
  CRANE_SHA256=c14340087103ba9dadf61d45acd20675490fd0ccbd56ac7901fc1b502137f44b
  python3 -c "import urllib.request; urllib.request.urlretrieve('https://github.com/google/go-containerregistry/releases/download/${CRANE_V}/go-containerregistry_Linux_x86_64.tar.gz', '/tmp/crane.tar.gz')" >> "$LOG" 2>&1 \
    && echo "$CRANE_SHA256  /tmp/crane.tar.gz" | sha256sum -c - >> "$LOG" 2>&1 \
    && mkdir -p "$HOME/.local/bin" \
    && tar -xzf /tmp/crane.tar.gz -C "$HOME/.local/bin" crane \
    && log "crane $(crane version 2>/dev/null || echo install-failed)" \
    || log "crane install failed — image step stays BLOCKED_REAL_ENV"
}
# GHCR images are private: authenticate crane with the read-only token the
# template references (absent = the image step records the registry refusal)
if command -v crane >/dev/null 2>&1 && [ -n "${AIVO_GHCR_READ_TOKEN:-}" ]; then
  printf '%s' "$AIVO_GHCR_READ_TOKEN" | crane auth login ghcr.io -u "${AIVO_GHCR_READ_USER:-artpromedia}" --password-stdin >/dev/null 2>>"$LOG" \
    && log "ghcr login OK" || log "ghcr login failed — image step will record the refusal"
fi

# toy CPU training tests thrash when torch claims every host core; the caps
# mirror how CI runners behave and typically speed the suite up severalfold
export OMP_NUM_THREADS=4 MKL_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 TOKENIZERS_PARALLELISM=false

# stale records from a prior attempt poison the summary decision (measured
# twice), and deleting the COMMITTED evidence breaks the truth gate the
# repo-tests step runs (the truth file cites those files) — so every run
# writes to its own out-dir OUTSIDE the repository tree
OUT_DIR="$Q/evidence-$PHASE-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$OUT_DIR"
log "run evidence dir: $OUT_DIR (committed evidence left intact)"

export AIVO_POD_ID="${RUNPOD_POD_ID:?}"
export AIVO_PRIVATE_EVIDENCE_DIR=/workspace/private-evidence
export AIVO_CHECKPOINT_DIR=/workspace/checkpoints
export AIVO_TRAINING_IMAGE_REF="${AIVO_RUNTIME_IMAGE_DIGEST:+ghcr.io/artpromedia/aivo-ali-training@${AIVO_RUNTIME_IMAGE_DIGEST}}"
: "${AIVO_TRAINING_IMAGE_REF:?AIVO_RUNTIME_IMAGE_DIGEST missing from the pod env}"

# The control-plane step alone gets the pod-scoped credential under the name it
# reads — env-scoped to the child so the probe (which FORBIDS
# AIVO_RUNPOD_API_KEY on a training pod) never sees it.
# Orchestrator exit codes are the overall DECISION (0 PASS / 2 BLOCKED /
# 3 HOLD — completion; unselected steps record HOLD), so only 1 FAIL and
# 4 REFUSED mean a halted run.
RC=0
env AIVO_RUNPOD_API_KEY="${RUNPOD_API_KEY:?}" bash infra/runpod/scripts/run_pod_qualification.sh \
  --steps control-plane --phase "$PHASE" --host-role pod --base-sha "$BASE_SHA" --out "$OUT_DIR" >> "$LOG" 2>&1 || RC=$?
log "control-plane invocation rc=$RC"

if [ "$RC" -ne 1 ] && [ "$RC" -ne 4 ]; then
  RC=0
  # capacity probes the REAL snapshot when the pod env names it (VERIFIED_FIT
  # against a fixture is HOLD by design)
  SNAP_ARGS=()
  [ -n "${AIVO_CAPACITY_SNAPSHOT_DIR:-}" ] && SNAP_ARGS=(--snapshot-config "$AIVO_CAPACITY_SNAPSHOT_DIR")
  # operator artifacts staged on the volume: the SIGNED egress-posture record
  # (the committed one stays unaccepted) and the operator-authored billing export
  [ -n "${AIVO_EGRESS_POSTURE_PATH:-}" ] && [ -f "$AIVO_EGRESS_POSTURE_PATH" ] \
    && SNAP_ARGS+=(--egress-posture "$AIVO_EGRESS_POSTURE_PATH")
  [ -n "${AIVO_BILLING_EXPORT_PATH:-}" ] && [ -f "$AIVO_BILLING_EXPORT_PATH" ] \
    && SNAP_ARGS+=(--billing-export "$AIVO_BILLING_EXPORT_PATH")
  bash infra/runpod/scripts/run_pod_qualification.sh \
    --steps probe,storage,image,repo-tests,capacity,dry-run,smoke,recovery,security,cost \
    "${SNAP_ARGS[@]}" \
    --phase "$PHASE" --host-role pod --base-sha "$BASE_SHA" --out "$OUT_DIR" >> "$LOG" 2>&1 || RC=$?
  log "main steps rc=$RC"
fi
case "$RC" in 0|2|3) RC=0 ;; esac  # completed-with-holds advances the phase; FAIL/REFUSED never does
log "qualification phase=$PHASE rc=$RC"
exit "$RC"
