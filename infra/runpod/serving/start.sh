#!/usr/bin/env bash
# Pod entrypoint (infra/runpod): vLLM on loopback :8001, then the AIVO
# runtime-contract adapter on :8000 — the ONLY exposed port. The adapter
# refuses to start without pinned model identity (adapter.py), so a pod
# with unset attribution env dies loudly here instead of serving unlabeled
# output.
set -euo pipefail

: "${AIVO_VLLM_MODEL:?AIVO_VLLM_MODEL is required (HF id of the approved, license-checked model)}"
# ADR 0024 / registry rule: never a floating revision. The pod loads EXACTLY
# the commit the acquisition record pins (fleet.json AIVO_VLLM_MODEL_REVISION).
: "${AIVO_VLLM_MODEL_REVISION:?AIVO_VLLM_MODEL_REVISION is required (the pinned 40-hex upstream commit)}"
if ! [[ "${AIVO_VLLM_MODEL_REVISION}" =~ ^[0-9a-f]{40}$ ]]; then
  echo '{"event": "refusing-to-start", "reason": "revision-not-pinned"}' >&2
  exit 2
fi

VLLM_PORT="${AIVO_VLLM_PORT:-8001}"
VLLM_ARGS=(
  --model "${AIVO_VLLM_MODEL}"
  --revision "${AIVO_VLLM_MODEL_REVISION}"
  --host 127.0.0.1
  --port "${VLLM_PORT}"
  --max-model-len "${AIVO_VLLM_MAX_MODEL_LEN:-8192}"
  --gpu-memory-utilization "${AIVO_VLLM_GPU_MEMORY_UTILIZATION:-0.92}"
)
# ADR 0024 pools: the reasoning parser separates private reasoning from the
# visible answer (the adapter drops it); the multimodal image ceiling.
if [[ -n "${AIVO_VLLM_REASONING_PARSER:-}" ]]; then
  VLLM_ARGS+=(--reasoning-parser "${AIVO_VLLM_REASONING_PARSER}")
fi
if [[ -n "${AIVO_VLLM_LIMIT_MM_IMAGES:-}" && "${AIVO_VLLM_LIMIT_MM_IMAGES}" != "0" ]]; then
  # dotted dict-key form (vLLM >= 0.10); the `image=N` value form was removed.
  VLLM_ARGS+=("--limit-mm-per-prompt.image=${AIVO_VLLM_LIMIT_MM_IMAGES}")
fi
# FP8 on Ada-generation cards (RTX 6000 Ada), AWQ/INT8 elsewhere — set only
# after the quantized model's quality is validated (ADR 0023).
if [[ -n "${AIVO_VLLM_QUANTIZATION:-}" ]]; then
  VLLM_ARGS+=(--quantization "${AIVO_VLLM_QUANTIZATION}")
fi
if [[ -n "${AIVO_VLLM_EXTRA_ARGS:-}" ]]; then
  # shellcheck disable=SC2206 — deliberate word-splitting of operator-supplied flags
  VLLM_ARGS+=(${AIVO_VLLM_EXTRA_ARGS})
fi

python3 -m vllm.entrypoints.openai.api_server "${VLLM_ARGS[@]}" &
VLLM_PID=$!
trap 'kill "${VLLM_PID}" 2>/dev/null || true' TERM INT EXIT

# Weight download + load can take minutes on first boot (network volume cache
# makes later boots fast). Poll /health rather than sleeping a guessed time.
DEADLINE=$(( $(date +%s) + ${AIVO_VLLM_STARTUP_TIMEOUT_SECONDS:-900} ))
until curl -sf "http://127.0.0.1:${VLLM_PORT}/health" >/dev/null 2>&1; do
  if ! kill -0 "${VLLM_PID}" 2>/dev/null; then
    echo '{"event": "vllm-exited-before-healthy"}' >&2
    exit 1
  fi
  if [[ $(date +%s) -ge ${DEADLINE} ]]; then
    echo '{"event": "vllm-startup-timeout"}' >&2
    exit 1
  fi
  sleep 5
done

exec python3 /app/adapter.py
