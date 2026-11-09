#!/usr/bin/env bash
# LoRAX dynamic multi-LoRA server: one base model in memory, per-student adapters hot-loaded by id
# from the shared adapters/ volume. Requires the NVIDIA Container Toolkit on the host.
#
# NOTE: flags are version-dependent — verify against the LoRAX docs for the tag you pin. The contract
# the web app needs is an OpenAI-compatible /v1/chat/completions that resolves `model` = adapter id.
set -euo pipefail

BASE_MODEL="${LORA_BASE_MODEL:-meta-llama/Llama-3.2-1B-Instruct}"
ADAPTER_DIR="${ADAPTER_DIR:-/adapters}"
PORT="${PORT:-8080}"
IMAGE="${LORAX_IMAGE:-ghcr.io/predibase/lorax:latest}"

exec docker run --rm --gpus all -p "${PORT}:80" \
  -v "${ADAPTER_DIR}:/data/adapters" \
  -e HUGGING_FACE_HUB_TOKEN="${HF_TOKEN:-}" \
  -e PREDIBASE_ADAPTER_SOURCE=local \
  "${IMAGE}" \
  --model-id "${BASE_MODEL}" \
  --adapter-source local
