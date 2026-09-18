#!/usr/bin/env bash
# Session 2 — ADR 0024 outstanding evidence: the default-tutoring pool's FP8
# checkpoint served NATIVELY (W8A8) on a Hopper card, on the SIGNED inference
# image, with the production argv/bounds. Session 1 (2026-09-15, pod
# f2gd8rkk8vfj87) measured the A100 fallback path (weight-only W8A16) and its
# FP8-vs-bf16 parity exceeded thresholds; the release attestations name
# "serving-path (Hopper W8A8, production image) parity" as the precondition
# for any traffic stage. This driver produces exactly that evidence and
# nothing else: it REFUSES to run on a non-Hopper card rather than silently
# re-measuring W8A16.
#
# Runs unattended as the pod's start command (uid 10001, no sshd):
# Hopper gate -> pod-control probe -> startup_validation -> vllm serve with
# the production argv -> v2 prompt bank over the OpenAI API -> verifier ->
# two parity scorecards -> evidence tarball on the network volume -> self-stop.
#
# Pod prerequisites (staged on the network volume BEFORE the pod starts):
#   /workspace/distill/            eval_model_serving.py, parity_scorecard.py,
#                                  verify_teacher_data.py, prompts.v2.jsonl
#                                  (canonical copies: ml/distill/ at this commit)
#   /workspace/session2/snapshots/qwen3.5-35b-a3b-fp8.json
#                                  = ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json
#   /workspace/session2/ref/tutor-bf16/{records.jsonl,verdict.json}
#                                  = ml/approvals/qwen3.5-35b-a3b/evidence/baseline-bf16/
#                                  (rung-03 bf16 reference — quantization parity)
#   /workspace/session2/ref/tutor-fp8-a100-serving/{records.jsonl,verdict.json}
#                                  = ml/approvals/qwen3.5-35b-a3b-fp8/evidence/serving-fp8-nonthinking/
#                                  (Session 1 A100 W8A16 serving records — execution-path parity)
#   /workspace/model-cache/models/huggingface/Qwen/Qwen3.5-35B-A3B-FP8/<rev>
#                                  receipted snapshot cache (read-only)
# Pod shape (Session 1 precedent): Secure Cloud, ONE H100 80GB (SXM or PCIe,
# sm90), image ghcr.io/artpromedia/aivo-ali-inference@$AIVO_RUNTIME_IMAGE_DIGEST,
# network volume at /workspace, no public port, start command:
#   timeout -s INT 21600 bash /workspace/distill/run_session2_serving.sh
set -uo pipefail
export PYTHONPATH=/opt/aivo/ml/runtime:/opt/aivo/ml/src HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
S=/workspace/session2
D=/workspace/distill
M=/workspace/model-cache/models/huggingface/Qwen
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
E=/workspace/evidence/session2-serving-$STAMP
IMAGE_DIGEST="${AIVO_RUNTIME_IMAGE_DIGEST:-sha256:d524b5ed9b6f81ccae275b359e3dac23c2b4a59289ca085b5e114fe03e7b1c10}"
mkdir -p "$E"
log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$E/session.log"; }

# Pod control uses RunPod's pod-scoped key (platform-injected RUNPOD_API_KEY).
# rest.runpod.io rejects the pod-scoped key (HTTP 403, measured 2026-09-15);
# GraphQL podStop accepts it. Every path is still tried and logged.
pod_control() {  # $1 = probe | stop
  python3 - "$1" <<'PY'
import json, os, shutil, subprocess, sys, time, urllib.error, urllib.request
mode = sys.argv[1]
pod = os.environ.get("RUNPOD_POD_ID"); key = os.environ.get("RUNPOD_API_KEY")
print(f"pod-control {mode}: RUNPOD_POD_ID={'set' if pod else 'MISSING'} RUNPOD_API_KEY={'set(len=%d)' % len(key) if key else 'MISSING'}")
if not (pod and key):
    raise SystemExit(2)
UA = {"User-Agent": "aivo-session2/1.0", "Authorization": f"Bearer {key}", "Content-Type": "application/json"}

def call(label, url, data=None, method="POST"):
    req = urllib.request.Request(url, data=data, method=method, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read().decode(errors="replace")
            print(f"{label}: HTTP {r.status} {body[:300]}")
            return r.status, body
    except urllib.error.HTTPError as e:
        print(f"{label}: HTTP {e.code} {e.read().decode(errors='replace')[:300]}")
    except Exception as e:  # DNS/egress/TLS — must be visible in the log
        print(f"{label}: ERROR {type(e).__name__}: {e}")
    return None, None

def gql(label, query):
    payload = json.dumps({"query": query}).encode()
    status, body = call(label, f"https://api.runpod.io/graphql?api_key={key}", payload)
    if status == 200 and body:
        try:
            doc = json.loads(body)
            return None if doc.get("errors") else doc.get("data")
        except ValueError:
            return None
    return None

if mode == "probe":
    data = gql("graphql pod read", 'query{pod(input:{podId:"%s"}){id desiredStatus}}' % pod)
    ok = bool(data and (data.get("pod") or {}).get("id") == pod)
    print("pod-control probe:", "OK" if ok else "FAILED (key cannot read own pod)")
    raise SystemExit(0 if ok else 3)

for attempt in range(1, 6):
    data = gql("graphql podStop", 'mutation{podStop(input:{podId:"%s"}){id desiredStatus}}' % pod)
    if data and (data.get("podStop") or {}).get("id") == pod:
        print("graphql podStop: OK", data["podStop"].get("desiredStatus"))
        raise SystemExit(0)
    status, _ = call("rest stop", f"https://rest.runpod.io/v1/pods/{pod}/stop")
    if status and 200 <= status < 300:
        raise SystemExit(0)
    if shutil.which("runpodctl"):
        r = subprocess.run(["runpodctl", "stop", "pod", pod], capture_output=True, text=True, timeout=120)
        print(f"runpodctl stop: rc={r.returncode} {(r.stdout + r.stderr).strip()[:300]}")
        if r.returncode == 0:
            raise SystemExit(0)
    print(f"self-stop attempt {attempt} failed; retrying")
    time.sleep(30 * attempt)
print("SELF-STOP FAILED after 5 attempts — pod is still billing; operator must stop it")
raise SystemExit(1)
PY
}

self_stop() {
  log "self-stop pod ${RUNPOD_POD_ID:-?}"
  pod_control stop >> "$E/session.log" 2>&1
  local rc=$?
  log "self-stop rc=$rc"
  [ "$rc" -eq 0 ] || touch "$E/SELF_STOP_FAILED"
}

kill_tree() {  # $1 pid, $2 signal — descendants first (vLLM engine workers are grandchildren)
  local c; for c in $(pgrep -P "$1" 2>/dev/null); do kill_tree "$c" "$2"; done
  kill -"$2" "$1" 2>/dev/null
}
finish() {
  trap - EXIT INT TERM
  log "finalising"
  local c; for c in $(pgrep -P $$ 2>/dev/null); do kill_tree "$c" TERM; done; sleep 2
  for c in $(pgrep -P $$ 2>/dev/null); do kill_tree "$c" KILL; done
  ( cd "$(dirname "$E")" && tar -czf "$E.tar.gz" "$(basename "$E")" && sha256sum "$E.tar.gz" > "$E.tar.gz.sha256" ) \
    && log "bundle $(cat "$E.tar.gz.sha256")"
  touch "$E/SESSION_DONE"
  self_stop
}
trap finish EXIT
# the outer `timeout -s INT` (hard deadline) must still run finish → bundle + self-stop
trap 'log "hard deadline / signal — aborting"; exit 124' INT TERM

# bash defers traps until a foreground command returns; `wait` is interruptible,
# so long steps run through this or the hard deadline would wait out the step
run_fg() { "$@" & wait $!; }

wait_health() {  # $1 = seconds
  local deadline=$(( $(date +%s) + $1 ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    if python3 -c "import urllib.request,sys; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5); sys.exit(0)" 2>/dev/null; then return 0; fi
    sleep 15
  done
  return 1
}

parity() {  # $1 out json, $2 model-id, $3 scorecard-id, $4 cand dir, $5 ref dir, $6 comparison
  [ -f "$4/verdict.json" ] && [ -f "$5/verdict.json" ] || { log "parity $3 skipped (missing inputs)"; return; }
  run_fg python3 "$D/parity_scorecard.py" --candidate-records "$4/records.jsonl" --candidate-verdict "$4/verdict.json" \
    --reference-records "$5/records.jsonl" --reference-verdict "$5/verdict.json" --prompts "$D/prompts.v2.jsonl" \
    --model-id "$2" --scorecard-id "$3" --comparison "$6" --out "$1" > "$1.log" 2>&1
  local rc=$?
  log "parity $3 rc=$rc $(python3 -c "import json;print(json.load(open('$1')).get('mechanicalAssessment'))" 2>/dev/null || tail -n 1 "$1.log")"
}

log "session2 start on image $IMAGE_DIGEST pod ${RUNPOD_POD_ID:-?}"
nvidia-smi --query-gpu=name,memory.total,compute_cap --format=csv,noheader >> "$E/session.log" 2>&1
id >> "$E/session.log"

# ---- Hopper gate: this session exists to measure NATIVE FP8 (W8A8). On sm<9.0
# vLLM silently serves the checkpoint through weight-only Marlin kernels
# (W8A16) — that evidence already exists from Session 1 and re-producing it
# here, labeled Hopper, would be worse than no run. Fail closed. ----
CAP=$(nvidia-smi --query-gpu=compute_cap --format=csv,noheader 2>/dev/null | head -n 1 | tr -d ' ')
case "$CAP" in
  9.*|1[0-9].*) log "hopper gate OK: compute capability $CAP" ;;
  *) log "REFUSED: compute capability '${CAP:-unmeasurable}' is not Hopper (sm90+) — wrong card for W8A8 evidence"; exit 3 ;;
esac

# fail closed: an unattended GPU pod that cannot prove it can stop itself must not start billing work
if ! pod_control probe >> "$E/session.log" 2>&1; then
  log "REFUSED: pod-scoped API key missing or cannot reach RunPod control plane — no self-stop guarantee; aborting before any eval"
  exit 3
fi

# ---- default-tutoring pool: production argv, identical to Session 1 and the
# committed pool bounds (max-model-len 32768, batched 16384, seqs 32, util 0.9,
# --quantization fp8) so the ONLY variable against Session 1 is the card. ----
DIR="$M/Qwen3.5-35B-A3B-FP8/9d1823d2dee688a6b25e77009dc727688c44936e"
WEIGHTS=sha256:ee5ed13eb0290d52f14e8d288e2b5771b0b3f97e44ae2961a5b59d0d44b4bc08
SNAPDOC="$S/snapshots/qwen3.5-35b-a3b-fp8.json"
OUT="$E/tutor-fp8-w8a8"; mkdir -p "$OUT"

# CC-10 gate wants cache.manifest_digest(aivo-manifest.json) == the SIGNED snapshot
# document's fileManifestDigest — NOT the registry's pinnedManifestDigest
MANIFEST=$(python3 -c "import json;print(json.load(open('$SNAPDOC'))['fileManifestDigest'])") || { log "REFUSED: snapshot document lacks fileManifestDigest"; exit 1; }
log "== tutor-fp8-w8a8: startup_validation (weights $WEIGHTS manifest $MANIFEST)"
run_fg python3 -m startup_validation --deployment-id "session2-$STAMP" --replica aivo-ali-inference-tutor-a \
  --snapshot-dir "$DIR" --weights-digest "$WEIGHTS" --manifest-digest "$MANIFEST" \
  --snapshot-document "$SNAPDOC" --required-approval-state approved_for_adaptation \
  --image-digest "$IMAGE_DIGEST" --served-model-name aivo-tutor --vision \
  > "$OUT/startup_validation.out" 2>&1
log "startup_validation rc=$? (no keyring / smoke runner on the pod: approvals signature-unverifiable and smoke blocked_real_env are inherent; hashes/pins are the meaningful steps)"

ARGV=(vllm serve "$DIR" --served-model-name aivo-tutor --load-format safetensors --dtype bfloat16
  --generation-config vllm --max-model-len 32768 --max-num-batched-tokens 16384
  --max-num-seqs 32 --gpu-memory-utilization 0.9 --reasoning-parser qwen3
  --limit-mm-per-prompt.image=4 --host 127.0.0.1 --port 8000 --no-enable-log-requests --disable-fastapi-docs
  --quantization fp8)
printf '%s\n' "${ARGV[@]}" > "$OUT/serve.argv"
log "serve: ${ARGV[*]}"
"${ARGV[@]}" > "$OUT/vllm.log" 2>&1 &
PID=$!
if ! wait_health 2400; then
  log "tutor-fp8-w8a8: vLLM did not become healthy in 40 min (production argv); see vllm.log"
  tail -n 40 "$OUT/vllm.log" >> "$E/session.log"
  kill "$PID" 2>/dev/null; wait "$PID" 2>/dev/null
  echo '{"vllmHealthy": false}' > "$OUT/verdict-serving.json"
  exit 1
fi
log "tutor-fp8-w8a8: healthy after $(( $(date +%s) - $(stat -c %Y "$OUT/serve.argv") ))s"
python3 -c "import urllib.request;print(urllib.request.urlopen('http://127.0.0.1:8000/version',timeout=10).read().decode())" > "$OUT/version.json" 2>/dev/null
# the W8A8 claim must be vLLM's own, not only nvidia-smi's: keep the kernel-selection lines
grep -iE 'fp8|marlin|cutlass|w8a8|w8a16|quantization' "$OUT/vllm.log" | head -n 40 > "$OUT/vllm-quantization-lines.log"

ARGVSTR=$(printf '%s ' "${ARGV[@]}")
SUB="$OUT/nonthinking"
log "tutor-fp8-w8a8/nonthinking: eval"
run_fg python3 "$D/eval_model_serving.py" --served-model-name aivo-tutor --snapshot-doc "$SNAPDOC" \
  --prompts "$D/prompts.v2.jsonl" --out-dir "$SUB" --max-new-tokens 768 --enable-thinking off \
  --image-digest "$IMAGE_DIGEST" --serve-argv "$ARGVSTR" --concurrency-probe 32 > "$SUB.run.log" 2>&1
log "tutor-fp8-w8a8/nonthinking: eval rc=$? records=$(wc -l < "$SUB/records.jsonl" 2>/dev/null || echo 0)"
run_fg python3 "$D/verify_teacher_data.py" --prompts "$D/prompts.v2.jsonl" --records "$SUB/records.jsonl" \
  --report "$SUB/verdict.json" > "$SUB/verify.log" 2>&1
log "tutor-fp8-w8a8/nonthinking: verify rc=$? $(tail -n 1 "$SUB/verify.log")"

kill "$PID" 2>/dev/null; wait "$PID" 2>/dev/null
log "tutor-fp8-w8a8: vLLM stopped"

# ---- parity: (1) the signers' ADR 0024 precondition — native-W8A8 serving vs
# the committed bf16 rung-03 reference (two snapshots -> quantization);
# (2) same snapshot, W8A8 vs Session 1's A100 W8A16 serving (execution-path). ----
parity "$E/parity-aivo-tutor-serving-h100-vs-bf16.json" aivo-tutor \
  sc-aivo-tutor-fp8-bf16-parity-serving-h100-0001 "$SUB" "$S/ref/tutor-bf16" quantization
parity "$E/parity-aivo-tutor-serving-h100-vs-a100.json" aivo-tutor \
  sc-aivo-tutor-w8a8-vs-w8a16-serving-0001 "$SUB" "$S/ref/tutor-fp8-a100-serving" execution-path
log "session2 done"
