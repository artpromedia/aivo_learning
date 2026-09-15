#!/usr/bin/env bash
# Session 1 — serving-path validation of the ADR 0024 pools on the SIGNED
# inference image (vLLM). Runs unattended as the pod's start command (uid 10001,
# no sshd): per pool, startup_validation -> vllm serve with the production
# argv/bounds -> v2 prompt bank over the OpenAI API -> verifier -> parity vs the
# committed references -> evidence tarball on the network volume -> self-stop.
set -uo pipefail
export PYTHONPATH=/opt/aivo/ml/runtime:/opt/aivo/ml/src HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
S=/workspace/session1
D=/workspace/distill
M=/workspace/model-cache/models/huggingface/Qwen
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
E=/workspace/evidence/session1-serving-$STAMP
IMAGE_DIGEST="${AIVO_RUNTIME_IMAGE_DIGEST:-sha256:d524b5ed9b6f81ccae275b359e3dac23c2b4a59289ca085b5e114fe03e7b1c10}"
mkdir -p "$E"
log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$E/session.log"; }

# Pod control uses RunPod's pod-scoped key (platform-injected RUNPOD_API_KEY); no
# operator key is on the pod. The pod-scoped key is known to work through GraphQL
# (runpodctl); REST acceptance is unverified, so every path is tried and logged.
pod_control() {  # $1 = probe | stop
  python3 - "$1" <<'PY'
import json, os, shutil, subprocess, sys, time, urllib.error, urllib.request
mode = sys.argv[1]
pod = os.environ.get("RUNPOD_POD_ID"); key = os.environ.get("RUNPOD_API_KEY")
print(f"pod-control {mode}: RUNPOD_POD_ID={'set' if pod else 'MISSING'} RUNPOD_API_KEY={'set(len=%d)' % len(key) if key else 'MISSING'}")
if not (pod and key):
    raise SystemExit(2)
UA = {"User-Agent": "aivo-session1/1.0", "Authorization": f"Bearer {key}", "Content-Type": "application/json"}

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
    status, _ = call("rest stop", f"https://rest.runpod.io/v1/pods/{pod}/stop")
    if status and 200 <= status < 300:
        raise SystemExit(0)
    data = gql("graphql podStop", 'mutation{podStop(input:{podId:"%s"}){id desiredStatus}}' % pod)
    if data and (data.get("podStop") or {}).get("id") == pod:
        print("graphql podStop: OK", data["podStop"].get("desiredStatus"))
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

# run_pool <tag> <replica> <served> <snapshot-dir> <weights> <snapdoc> <quant|-> <maxlen> <batched> <seqs> <gpuutil> <thinking on|off|both> <thinking_tokens>
run_pool() {
  local tag=$1 replica=$2 served=$3 dir=$4 weights=$5 snapdoc=$6 quant=$7 maxlen=$8 batched=$9 seqs=${10} gpuutil=${11} thinking=${12} ttok=${13}
  local out="$E/$tag"; mkdir -p "$out"
  # CC-10 gate wants cache.manifest_digest(aivo-manifest.json) == the SIGNED snapshot document's
  # fileManifestDigest — NOT the registry's pinnedManifestDigest (a digest over the upstream row listing)
  local manifest; manifest=$(python3 -c "import json,sys;d=json.load(open('$snapdoc'));print(d['fileManifestDigest'])") || { log "$tag: snapshot document lacks fileManifestDigest"; return 1; }
  log "== $tag: startup_validation (weights $weights manifest $manifest)"
  run_fg python3 -m startup_validation --deployment-id "session1-$STAMP" --replica "$replica" \
    --snapshot-dir "$dir" --weights-digest "$weights" --manifest-digest "$manifest" \
    --snapshot-document "$snapdoc" --required-approval-state approved_for_adaptation \
    --image-digest "$IMAGE_DIGEST" --served-model-name "$served" --vision \
    > "$out/startup_validation.out" 2>&1
  log "startup_validation rc=$? (CLI has no smoke runner and the pod carries no keyring: smoke steps read blocked_real_env, approvals signature-unverifiable; hashes/pins are the meaningful steps here)"

  local argv=(vllm serve "$dir" --served-model-name "$served" --load-format safetensors --dtype bfloat16
    --generation-config vllm --max-model-len "$maxlen" --max-num-batched-tokens "$batched"
    --max-num-seqs "$seqs" --gpu-memory-utilization "$gpuutil" --reasoning-parser qwen3
    --limit-mm-per-prompt.image=4 --host 127.0.0.1 --port 8000 --no-enable-log-requests --disable-fastapi-docs)
  [ "$quant" != "-" ] && argv+=(--quantization "$quant")
  printf '%s\n' "${argv[@]}" > "$out/serve.argv"
  log "serve: ${argv[*]}"
  "${argv[@]}" > "$out/vllm.log" 2>&1 &
  local pid=$!
  if ! wait_health 2400; then
    log "$tag: vLLM did not become healthy in 40 min (production argv); see vllm.log"; tail -n 40 "$out/vllm.log" >> "$E/session.log"
    kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
    echo '{"vllmHealthy": false}' > "$out/verdict-serving.json"
    return 1
  fi
  log "$tag: healthy after $(( $(date +%s) - $(stat -c %Y "$out/serve.argv") ))s"
  python3 -c "import urllib.request,json;print(urllib.request.urlopen('http://127.0.0.1:8000/version',timeout=10).read().decode())" > "$out/version.json" 2>/dev/null

  local argvstr; argvstr=$(printf '%s ' "${argv[@]}")
  run_eval() {  # $1 sub-tag, $2 thinking on|off, $3 max tokens, $4 concurrency
    local sub="$out/$1"
    log "$tag/$1: eval"
    run_fg python3 "$S/eval_model_serving.py" --served-model-name "$served" --snapshot-doc "$snapdoc" \
      --prompts "$D/prompts.v2.jsonl" --out-dir "$sub" --max-new-tokens "$3" --enable-thinking "$2" \
      --image-digest "$IMAGE_DIGEST" --serve-argv "$argvstr" --concurrency-probe "$4" > "$sub.run.log" 2>&1
    log "$tag/$1: eval rc=$? records=$(wc -l < "$sub/records.jsonl" 2>/dev/null || echo 0)"
    run_fg python3 "$D/verify_teacher_data.py" --prompts "$D/prompts.v2.jsonl" --records "$sub/records.jsonl" \
      --report "$sub/verdict.json" > "$sub/verify.log" 2>&1
    log "$tag/$1: verify rc=$? $(tail -n 1 "$sub/verify.log")"
  }
  if [ "$thinking" = "off" ] || [ "$thinking" = "both" ]; then run_eval nonthinking off 768 "$seqs"; fi
  if [ "$thinking" = "on" ] || [ "$thinking" = "both" ]; then run_eval thinking on "$ttok" 0; fi

  kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
  log "$tag: vLLM stopped"
  return 0
}

parity() {  # $1 out json, $2 model-id, $3 scorecard-id, $4 cand dir, $5 ref dir, $6 comparison (quantization|execution-path)
  [ -f "$4/verdict.json" ] && [ -f "$5/verdict.json" ] || { log "parity $3 skipped (missing inputs)"; return; }
  run_fg python3 "$D/parity_scorecard.py" --candidate-records "$4/records.jsonl" --candidate-verdict "$4/verdict.json" \
    --reference-records "$5/records.jsonl" --reference-verdict "$5/verdict.json" --prompts "$D/prompts.v2.jsonl" \
    --model-id "$2" --scorecard-id "$3" --comparison "$6" --out "$1" > "$1.log" 2>&1
  local rc=$?
  log "parity $3 rc=$rc $(python3 -c "import json;print(json.load(open('$1')).get('mechanicalAssessment'))" 2>/dev/null || tail -n 1 "$1.log")"
}

log "session1 start on image $IMAGE_DIGEST pod ${RUNPOD_POD_ID:-?}"
nvidia-smi --query-gpu=name,memory.total --format=csv,noheader >> "$E/session.log" 2>&1
id >> "$E/session.log"
# fail closed: an unattended GPU pod that cannot prove it can stop itself must not start billing work
if ! pod_control probe >> "$E/session.log" 2>&1; then
  log "REFUSED: pod-scoped API key missing or cannot reach RunPod control plane — no self-stop guarantee; aborting before any eval"
  exit 3
fi

# ---- default-tutoring pool: Qwen3.5-35B-A3B-FP8 (production argv incl. --quantization fp8) ----
run_pool tutor-fp8 aivo-ali-inference-tutor-a aivo-tutor \
  "$M/Qwen3.5-35B-A3B-FP8/9d1823d2dee688a6b25e77009dc727688c44936e" \
  sha256:ee5ed13eb0290d52f14e8d288e2b5771b0b3f97e44ae2961a5b59d0d44b4bc08 \
  "$S/snapshots/qwen3.5-35b-a3b-fp8.json" fp8 32768 16384 32 0.9 off 0

# ---- advanced-reasoning pool: Qwen3.8-27B bf16 (production argv; fall back to 32K ctx only if 64K cannot start) ----
if ! run_pool reasoner aivo-ali-inference-reasoner-a aivo-reasoner \
  "$M/Qwen3.8-27B/1d4bf0f2ff6012fd82039f2fa52739d0dd7c60c0" \
  sha256:d79679ff3a6691e34c4a9b8dd9ac7d095b5d8e2a92c75270b8ec4ebb409e42b1 \
  "$S/snapshots/qwen3.8-27b.json" - 65536 16384 16 0.92 both 3072; then
  log "reasoner: RETRY with max-model-len 32768 (DEVIATION from production bounds — recorded)"
  echo '{"deviation":"max-model-len 32768 instead of 65536: production bounds did not start on this card"}' > "$E/reasoner-DEVIATION.json"
  run_pool reasoner-32k aivo-ali-inference-reasoner-a aivo-reasoner \
    "$M/Qwen3.8-27B/1d4bf0f2ff6012fd82039f2fa52739d0dd7c60c0" \
    sha256:d79679ff3a6691e34c4a9b8dd9ac7d095b5d8e2a92c75270b8ec4ebb409e42b1 \
    "$S/snapshots/qwen3.8-27b.json" - 32768 16384 16 0.92 both 3072
fi

# ---- parity: serving FP8 vs committed bf16 reference (the signers' precondition, two snapshots),
#      plus same-snapshot cross-path checks (vLLM serving vs the transformers pre-approval harness) ----
parity "$E/parity-aivo-tutor-serving-vs-bf16.json" aivo-tutor sc-aivo-tutor-fp8-bf16-parity-serving-0001 "$E/tutor-fp8/nonthinking" "$S/ref/tutor-bf16" quantization
parity "$E/parity-aivo-tutor-serving-vs-transformers.json" aivo-tutor sc-aivo-tutor-fp8-path-parity-0001 "$E/tutor-fp8/nonthinking" "$S/ref/tutor-fp8-transformers" execution-path
R="$E/reasoner"; [ -d "$E/reasoner-32k" ] && R="$E/reasoner-32k"
parity "$E/parity-aivo-reasoner-serving-vs-transformers-nonthinking.json" aivo-reasoner sc-aivo-reasoner-path-parity-nonthinking-0001 "$R/nonthinking" "$S/ref/reasoner-nonthinking" execution-path
parity "$E/parity-aivo-reasoner-serving-vs-transformers-thinking.json" aivo-reasoner sc-aivo-reasoner-path-parity-thinking-0001 "$R/thinking" "$S/ref/reasoner-thinking" execution-path
log "session1 done"
