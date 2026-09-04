# AIVO Runpod runtime image: vLLM + the runtime-contract adapter
# (infra/runpod/serving). Build with the vLLM tag PINNED — `latest` is only
# the default so the build fails toward a decision, not silently drifting:
#
#   docker build --build-arg VLLM_TAG=v0.8.5 \
#     -t <registry>/aivo-runtime-vllm:<tag> infra/runpod/serving/
#
ARG VLLM_TAG=latest
FROM vllm/vllm-openai:${VLLM_TAG}

COPY adapter.py start.sh /app/
RUN chmod +x /app/start.sh

# The base image's entrypoint IS the OpenAI server; replace it with the
# supervised pair (vLLM on loopback, adapter on the exposed port).
EXPOSE 8000
ENTRYPOINT ["/bin/bash", "/app/start.sh"]
