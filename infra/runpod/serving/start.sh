#!/usr/bin/env bash
# RETIRED (C08/C09, 2026-09-22). This lane — vLLM on 127.0.0.1:8001 plus a
# path-secret adapter (/t/<token>/…) on :8000 — is no longer a supported
# Pod entrypoint. It exits 2 on purpose so a Pod template that still points
# here dies loudly instead of serving through the retired contract.
#
# The ONE supported inference entrypoint is the canonical signed image:
#
#   docker/Dockerfile.ali-inference
#   CMD python3 -m supervisor --release-target /etc/aivo/release-target.json
#
# ml/runtime/supervisor.py runs the static startup gate, seals the cache,
# starts vLLM on loopback, then the authenticated Aivo ingress
# (ml/runtime/ingress.py: /invoke + /healthz + /ping on the declared port,
# x-aivo-runtime-token header or mutual TLS — never a secret in the URL
# path), live-verifies through it and only then flips readiness. See
# infra/runpod/serving/README.md and
# docs/aivo-model-program/RUNTIME_NETWORK_BRIDGE.md.
set -euo pipefail

cat >&2 <<'EOF'
{"event": "refusing-to-start", "reason": "serving-lane-retired", "detail": "infra/runpod/serving is retired; use the canonical image docker/Dockerfile.ali-inference (CMD: python3 -m supervisor --release-target /etc/aivo/release-target.json). See infra/runpod/serving/README.md"}
EOF
exit 2
