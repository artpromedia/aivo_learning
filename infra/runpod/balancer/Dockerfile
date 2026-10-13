# AIVO runtime balancer (infra/runpod/balancer) — stdlib-only, so the image
# is just Python. Build:
#   docker build -f infra/runpod/balancer/Dockerfile --build-arg
#     BALANCER_BASE_IMAGE=python@sha256:<reviewed-digest> -t <registry>/<tag> .
ARG BALANCER_BASE_IMAGE=python@sha256:0000000000000000000000000000000000000000000000000000000000000000
FROM ${BALANCER_BASE_IMAGE}

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY infra/runpod/balancer/balancer.py /app/balancer.py
USER 10001:10001

EXPOSE 8000
ENTRYPOINT ["python3", "/app/balancer.py"]
