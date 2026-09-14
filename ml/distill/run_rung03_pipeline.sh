#!/usr/bin/env bash
# CC-29 rung 03 evidence pipeline — runs detached on the training pod.
set -uo pipefail
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PYTHONPATH=/opt/aivo/ml/src
# FP8 dequant on sm80 fragments the caching allocator (53 GiB reserved-unusable at 5% loaded)
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
cd /opt/aivo/ml
D=/workspace/distill
E=/workspace/evidence/cc29-rung03
L=/workspace/ladders-signed
M=/workspace/model-cache/models/huggingface/Qwen
P=$D/prompts.v2.jsonl
mkdir -p "$E"
log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$E/pipeline.log"; }

# slug | model dir | extra harness args
run_base() {
  local slug=$1 dir=$2 tag=$3; shift 3
  local out="$E/$tag"
  if [[ -f "$out/verdict.json" ]]; then log "skip $tag (verdict exists)"; return 0; fi
  rm -rf "$out"; mkdir -p "$out"
  log "start $tag"
  python3 "$D/eval_model_baseline.py" --snapshot-doc "$L/$slug/00-snapshot.json" \
    --model-dir "$dir" --prompts "$P" --out-dir "$out" "$@" > "$out/run.log" 2>&1
  local rc=$?
  log "eval $tag rc=$rc records=$(wc -l < "$out/records.jsonl" 2>/dev/null || echo 0)"
  [[ $rc -ne 0 ]] && return $rc
  python3 "$D/verify_teacher_data.py" --prompts "$P" --records "$out/records.jsonl" \
    --report "$out/verdict.json" > "$out/verify.log" 2>&1
  log "verify $tag rc=$? $(python3 -c "import json;v=json.load(open('$out/verdict.json'));print({k:v[k] for k in v if k in ('verdict','total','passed','failed','faults','faultCount')})" 2>/dev/null)"
}

REASONER=$M/Qwen3.8-27B/1d4bf0f2ff6012fd82039f2fa52739d0dd7c60c0
TUTOR_FP8=$M/Qwen3.5-35B-A3B-FP8/9d1823d2dee688a6b25e77009dc727688c44936e
TUTOR_BF16=$M/Qwen3.5-35B-A3B/59d61f3ce65a6d9863b86d2e96597125219dc754

# 1. production-default (non-thinking) runs, identical greedy params for parity
run_base qwen3.8-27b        "$REASONER"   reasoner-nonthinking --max-new-tokens 768 --enable-thinking off
run_base qwen3.5-35b-a3b-fp8 "$TUTOR_FP8" tutor-fp8            --max-new-tokens 768 --enable-thinking off --load-device cpu
run_base qwen3.5-35b-a3b    "$TUTOR_BF16" tutor-bf16-ref       --max-new-tokens 768 --enable-thinking off

# 2. FP8 vs bf16 parity scorecard for aivo-tutor
if [[ -f $E/tutor-fp8/verdict.json && -f $E/tutor-bf16-ref/verdict.json ]]; then
  log "start parity"
  python3 "$D/parity_scorecard.py" --candidate-records "$E/tutor-fp8/records.jsonl" \
    --candidate-verdict "$E/tutor-fp8/verdict.json" --reference-records "$E/tutor-bf16-ref/records.jsonl" \
    --reference-verdict "$E/tutor-bf16-ref/verdict.json" --prompts "$P" --model-id aivo-tutor \
    --out "$E/parity-aivo-tutor.json" > "$E/parity.log" 2>&1
  log "parity rc=$?"
fi

# 3. reasoner in its production (thinking) mode — largest token budget, last
run_base qwen3.8-27b "$REASONER" reasoner-thinking --max-new-tokens 3072 --enable-thinking on

log "pipeline done"
touch "$E/PIPELINE_DONE"

# Bundle the evidence on the network volume, then release the GPU. The stop uses
# RunPod's pod-scoped key (injected by the platform); no operator key is on the pod.
if [[ "${RUNG03_SELF_STOP:-0}" == "1" ]]; then
  tar -C "$(dirname "$E")" --exclude='smoke-*' -czf "$E.tar.gz" "$(basename "$E")" \
    && sha256sum "$E.tar.gz" > "$E.tar.gz.sha256"
  log "evidence bundle $(cat "$E.tar.gz.sha256" 2>/dev/null || echo FAILED)"
  log "self-stop pod $RUNPOD_POD_ID"
  runpodctl stop pod "$RUNPOD_POD_ID" 2>&1 | tee -a "$E/pipeline.log"
fi
