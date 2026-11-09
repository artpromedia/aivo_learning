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
ARG VLLM_TAG=latest
FROM vllm/vllm-openai:${VLLM_TAG}

COPY adapter.py start.sh /app/
RUN chmod +x /app/start.sh

# No port is exposed: nothing here listens.
ENTRYPOINT ["/bin/bash", "/app/start.sh"]
