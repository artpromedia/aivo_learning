# AIVO runtime balancer (infra/runpod/balancer) — stdlib-only, so the image
# is just Python. Build:
#   docker build -t <registry>/aivo-runtime-balancer:<tag> infra/runpod/balancer/
FROM python:3.12-slim

RUN useradd --no-create-home --uid 10001 balancer
COPY balancer.py /app/balancer.py
USER balancer

EXPOSE 8000
ENTRYPOINT ["python3", "/app/balancer.py"]
