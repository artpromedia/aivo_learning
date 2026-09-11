# AIVO Runpod runtime image: vLLM + the runtime-contract adapter
# (infra/runpod/serving). Build with the vLLM tag PINNED — `latest` is only
# the default so the build fails toward a decision, not silently drifting:
#
#   docker build --build-arg VLLM_TAG=v0.29.0 \
#     -t <registry>/aivo-runtime-vllm:<tag> infra/runpod/serving/
#
# Floor: vLLM >= v0.17.0 — the first release whose model registry carries the
# Qwen3_5(Moe)ForConditionalGeneration architectures of the ADR 0024 pools
# (v0.8.5 .. v0.16.0 cannot load them). start.sh and fleet.json speak the
# v0.29.0 flag vocabulary (--no-enable-log-requests, --limit-mm-per-prompt.image=N);
# keep VLLM_TAG in step with ml/runtime/vllm_config.py PINNED_VLLM_TAG.
ARG VLLM_TAG=latest
FROM vllm/vllm-openai:${VLLM_TAG}

COPY adapter.py start.sh /app/
RUN chmod +x /app/start.sh

# The base image's entrypoint IS the OpenAI server; replace it with the
# supervised pair (vLLM on loopback, adapter on the exposed port).
EXPOSE 8000
ENTRYPOINT ["/bin/bash", "/app/start.sh"]
