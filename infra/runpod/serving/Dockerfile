# RETIRED (C08/C09, 2026-09-22): the path-secret serving lane.
#
# This image no longer serves: its entrypoint (start.sh) refuses to start
# with exit 2 and points at the canonical signed image. Build the supported
# image instead:
#
#   docker build -f docker/Dockerfile.ali-inference -t aivo-ali-inference .
#   # CMD: python3 -m supervisor --release-target /etc/aivo/release-target.json
#
# Kept so an old template that still names this Dockerfile builds something
# that dies loudly rather than silently serving through the retired
# /t/<token> contract. See infra/runpod/serving/README.md.
#
# Base pinned by tag AND digest, never `latest` (scripts/ci/check-supply-chain-pins.mjs):
# v0.32.0 is the repo's reviewed vLLM release (ml/runtime/vllm_config.py
# PINNED_VLLM_TAG). The digest is the multi-arch index of that tag (resolved
# 2026-11-04); its linux/amd64 child is the reviewed digest recorded in
# infra/k8s/model-serving/supply-chain-record.json. Override the whole ref,
# tag@digest, with --build-arg VLLM_IMAGE=vllm/vllm-openai:<tag>@sha256:<digest>.
ARG VLLM_IMAGE=vllm/vllm-openai:v0.32.0@sha256:befccf0e7e4089aa23926bb6f887a85c0d46c2a99e6de5c5ffdf5cb7957c5b34
FROM ${VLLM_IMAGE}

COPY adapter.py start.sh /app/
RUN chmod +x /app/start.sh

# No port is exposed: nothing here listens.
ENTRYPOINT ["/bin/bash", "/app/start.sh"]
