#!/usr/bin/env bash
# Registry-bound edu-eval run against the SERVING stack — the dual-model
# traffic gate's outstanding evidence (MODEL_PROGRAM_TRUTH
# dualModelRoutingStatus). Serves the approved FP8 snapshot with the EXACT
# production tutor argv on a Hopper card (the pool's execution path), runs
# the signed edu-eval suite through the OpenAI surface via
# ml/distill/eval_suite_serving.py, and leaves a registry-bound scorecard
# for the signers. Same unattended conventions as run_session2_serving.sh:
# Hopper gate -> pod-control probe -> serve -> eval -> bundle -> self-stop.
#
# Staged on the network volume BEFORE the pod starts:
#   /workspace/ops/repository/<sha256>.tar.gz   git archive of the commit under
#                                               evaluation (AIVO_REPO_ARCHIVE_SHA256)
#   /workspace/model-cache/models/huggingface/Qwen/Qwen3.5-35B-A3B-FP8/<rev>
# Pod env: AIVO_REPO_ARCHIVE_SHA256, AIVO_CODE_SHA (the commit the archive
# equals), AIVO_RUNTIME_IMAGE_DIGEST. Optional: AIVO_ACQUISITION_DIGEST (bind
# the scorecard to a stock binding's canonical acquisition digest) and
# AIVO_SCORECARD_ID and AIVO_EVIDENCE_STAMP (the evidence bundle name, so an
# operator can fetch it with infra/runpod/scripts/download_evidence.py).
# Image: the SIGNED inference build.
set -uo pipefail
export PYTHONPATH=/opt/aivo/ml/runtime:/opt/aivo/ml/src HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
ARCHIVE_SHA256="${AIVO_REPO_ARCHIVE_SHA256:?}"
CODE_SHA="${AIVO_CODE_SHA:?the commit the staged archive equals}"
IMAGE_DIGEST="${AIVO_RUNTIME_IMAGE_DIGEST:-sha256:d524b5ed9b6f81ccae275b359e3dac23c2b4a59289ca085b5e114fe03e7b1c10}"
SCORECARD_ID="${AIVO_SCORECARD_ID:-sc-aivo-tutor-edu-eval-serving-0001}"
M=/workspace/model-cache/models/huggingface/Qwen
STAMP="${AIVO_EVIDENCE_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
[[ "$STAMP" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || { echo "REFUSED: AIVO_EVIDENCE_STAMP must be YYYYMMDDTHHMMSSZ"; exit 2; }
E=/workspace/evidence/edu-eval-serving-$STAMP
mkdir -p "$E"
log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$E/session.log"; }

pod_control() {  # $1 = probe | stop — pod-scoped key; GraphQL (REST 403s it)
  python3 - "$1" <<'PY'
import json, os, sys, time, urllib.request
mode = sys.argv[1]
pod = os.environ.get("RUNPOD_POD_ID"); key = os.environ.get("RUNPOD_API_KEY")
print(f"pod-control {mode}: RUNPOD_POD_ID={'set' if pod else 'MISSING'} RUNPOD_API_KEY={'set' if key else 'MISSING'}")
if not (pod and key):
    raise SystemExit(2)
def gql(query):
    req = urllib.request.Request("https://api.runpod.io/graphql",
        data=json.dumps({"query": query}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}",
                 "User-Agent": "aivo-edu-eval/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            doc = json.load(r)
            return None if doc.get("errors") else doc.get("data")
    except Exception as e:  # noqa: BLE001 — visibility in a pod log
        print(f"gql: {type(e).__name__}: {e}")
        return None
if mode == "probe":
    data = gql('query{pod(input:{podId:"%s"}){id}}' % pod)
    ok = bool(data and (data.get("pod") or {}).get("id") == pod)
    print("pod-control probe:", "OK" if ok else "FAILED")
    raise SystemExit(0 if ok else 3)
for attempt in range(1, 6):
    data = gql('mutation{podStop(input:{podId:"%s"}){id}}' % pod)
    if data and (data.get("podStop") or {}).get("id") == pod:
        print("podStop: OK")
        raise SystemExit(0)
    print(f"self-stop attempt {attempt} failed; retrying")
    time.sleep(30 * attempt)
print("SELF-STOP FAILED — pod still billing; operator must stop it")
raise SystemExit(1)
PY
}

kill_tree() { local c; for c in $(pgrep -P "$1" 2>/dev/null); do kill_tree "$c" "$2"; done; kill -"$2" "$1" 2>/dev/null; }
finish() {
  trap - EXIT INT TERM
  log "finalising"
  local c; for c in $(pgrep -P $$ 2>/dev/null); do kill_tree "$c" TERM; done; sleep 2
  for c in $(pgrep -P $$ 2>/dev/null); do kill_tree "$c" KILL; done
  ( cd "$(dirname "$E")" && tar -czf "$E.tar.gz" "$(basename "$E")" && sha256sum "$E.tar.gz" > "$E.tar.gz.sha256" ) \
    && log "bundle $(cat "$E.tar.gz.sha256")"
  log "self-stop"
  pod_control stop >> "$E/session.log" 2>&1 || true
  for i in $(seq 1 30); do sleep 60; [ $((i % 10)) -eq 0 ] && pod_control stop >> "$E/session.log" 2>&1; done
}
trap finish EXIT
trap 'log "hard deadline / signal — aborting"; exit 124' INT TERM
run_fg() { "$@" & wait $!; }

wait_health() {
  local deadline=$(( $(date +%s) + $1 ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    if python3 -c "import urllib.request,sys; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5); sys.exit(0)" 2>/dev/null; then return 0; fi
    sleep 15
  done
  return 1
}

log "edu-eval-serving start on image $IMAGE_DIGEST pod ${RUNPOD_POD_ID:-?} code $CODE_SHA"
nvidia-smi --query-gpu=name,memory.total,compute_cap --format=csv,noheader >> "$E/session.log" 2>&1

# the pool's production execution path is native W8A8 — wrong card, wrong evidence.
# AIVO_EVAL_ALLOW_AMPERE=1 measures an sm80 serving pool (the A100 serverless
# endpoints) instead; the card is recorded in the scorecard's runtimeDescriptor.
CAP=$(nvidia-smi --query-gpu=compute_cap --format=csv,noheader 2>/dev/null | head -n 1 | tr -d ' ')
case "$CAP" in
  9.*|1[0-9].*) log "hopper gate OK: compute capability $CAP" ;;
  8.0) if [ "${AIVO_EVAL_ALLOW_AMPERE:-}" = "1" ]; then
         log "ampere opt-in: compute capability $CAP — evidence is for the sm80 serving pool only"
       else
         log "REFUSED: compute capability '$CAP' is not Hopper (sm90+); set AIVO_EVAL_ALLOW_AMPERE=1 for an sm80 pool"; exit 3
       fi ;;
  *) log "REFUSED: compute capability '${CAP:-unmeasurable}' is not Hopper (sm90+)"; exit 3 ;;
esac
if ! pod_control probe >> "$E/session.log" 2>&1; then
  log "REFUSED: cannot prove self-stop; aborting before any billable work"
  exit 3
fi

# the evaluated tree: digest-verified archive of the named commit
ARCHIVE="/workspace/ops/repository/${ARCHIVE_SHA256}.tar.gz"
echo "$ARCHIVE_SHA256  $ARCHIVE" | sha256sum -c - >> "$E/session.log" 2>&1 || { log "REFUSED: archive digest mismatch"; exit 4; }
REPO=/workspace/edu-eval/repo-$ARCHIVE_SHA256
if [ ! -d "$REPO/ml" ]; then
  mkdir -p "$REPO" && tar -xzf "$ARCHIVE" -C "$REPO" && log "archive extracted to $REPO"
fi

DIR="$M/Qwen3.5-35B-A3B-FP8/9d1823d2dee688a6b25e77009dc727688c44936e"
# the governed snapshot store layout (snapshots/<candidateId>/<revision>/)
[ -d "$DIR" ] || DIR=/workspace/snapshots/qwen3.5-35b-a3b-fp8/9d1823d2dee688a6b25e77009dc727688c44936e
SNAPDOC="$REPO/ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json"
[ -d "$DIR" ] || { log "REFUSED: snapshot cache missing at $DIR"; exit 1; }

ARGV=(vllm serve "$DIR" --served-model-name aivo-tutor --load-format safetensors --dtype bfloat16
  --generation-config vllm --max-model-len 32768 --max-num-batched-tokens 16384
  --max-num-seqs 32 --gpu-memory-utilization 0.9 --reasoning-parser qwen3
  --limit-mm-per-prompt.image=4 --host 127.0.0.1 --port 8000 --no-enable-log-requests --disable-fastapi-docs
  --quantization fp8)
printf '%s\n' "${ARGV[@]}" > "$E/serve.argv"
log "serve: ${ARGV[*]}"
"${ARGV[@]}" > "$E/vllm.log" 2>&1 &
PID=$!
if ! wait_health 2400; then
  log "vLLM did not become healthy in 40 min"; tail -n 40 "$E/vllm.log" >> "$E/session.log"
  kill "$PID" 2>/dev/null; wait "$PID" 2>/dev/null
  exit 1
fi
log "vLLM healthy"
grep -iE 'fp8|marlin|cutlass|w8a8|w8a16|quantization' "$E/vllm.log" | head -n 40 > "$E/vllm-quantization-lines.log"

ARGVSTR=$(printf '%s ' "${ARGV[@]}")
EXTRA=()
[ -n "${AIVO_ACQUISITION_DIGEST:-}" ] && EXTRA+=(--acquisition-digest "$AIVO_ACQUISITION_DIGEST")
RC=0
run_fg python3 "$REPO/ml/distill/eval_suite_serving.py" \
  --served-model-name aivo-tutor --snapshot-doc "$SNAPDOC" \
  --suite-record "$REPO/ml/evals/registry/suites/edu-eval-1.0.2.json" \
  --image-digest "$IMAGE_DIGEST" --serve-argv "$ARGVSTR" --code-sha "$CODE_SHA" \
  --model-id aivo-tutor --scorecard-id "$SCORECARD_ID" "${EXTRA[@]}" \
  --out-dir "$E/run" --max-new-tokens 512 --enable-thinking off > "$E/driver.log" 2>&1 || RC=$?
log "eval_suite_serving rc=$RC $(tail -n 3 "$E/driver.log" | tr '\n' ' ')"

kill "$PID" 2>/dev/null; wait "$PID" 2>/dev/null
log "vLLM stopped; edu-eval-serving done rc=$RC"
exit "$RC"
