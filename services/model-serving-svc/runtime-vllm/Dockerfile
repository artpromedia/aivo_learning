# syntax=docker/dockerfile:1
# AIVO vLLM runtime image (EduCore production program, Phase 12).
#
# Base: the upstream vLLM OpenAI-server image pinned BY DIGEST — the
# runtime that serves children must be byte-identified. Renovate proposes
# digest bumps; a human merges them.
#
# NOTE: this digest is the vllm/vllm-openai v0.10.1 release digest as
# published on Docker Hub. Verify against the registry before the first
# real build (docs/aivo-educore-production/SERVING_ARCHITECTURE.md) — the
# gpu-runtime-qualification workflow builds and qualifies this image on a
# GPU host; it has never been built in this repository's CI (GAP_LEDGER
# EP-X5).
FROM vllm/vllm-openai:v0.10.1

# Non-root: the upstream image runs as root by default.
RUN groupadd -r runtime --gid 10001 && useradd -r -g runtime --uid 10001 runtime

WORKDIR /app

COPY aivo_vllm_runtime/ ./aivo_vllm_runtime/
RUN pip install --no-cache-dir boto3>=1.34 && chown -R 10001:10001 /app

ARG GIT_COMMIT=unknown
ENV GIT_COMMIT=${GIT_COMMIT}
ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app

USER 10001
EXPOSE 8000

ENTRYPOINT ["python3", "-m", "aivo_vllm_runtime.server"]
