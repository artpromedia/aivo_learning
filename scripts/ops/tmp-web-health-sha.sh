#!/usr/bin/env bash
# What does the web surface's /api/health actually return — edge vs origin?
set -uo pipefail
echo "=== public edge (Cloudflare) ==="
curl -s -m 10 -H "accept: application/json" https://staging.aivolearning.com/api/health | head -c 400; echo
echo "=== in-cluster web-learner service, same path ==="
kubectl -n aivo-staging run relprobe --rm -i --restart=Never --image=curlimages/curl:8.10.1 -q -- \
  sh -c 'curl -s -m 8 -H "accept: application/json" http://web-learner/api/health | head -c 400' 2>/dev/null; echo
echo "=== web-learner pods: image + env GIT_SHA ==="
kubectl -n aivo-staging get pods -l app.kubernetes.io/name=web-learner -o jsonpath='{range .items[*]}{.metadata.name}{"  "}{.status.phase}{"  "}{.spec.containers[0].image}{"\n"}{end}'
kubectl -n aivo-staging exec deploy/web-learner -- sh -c 'echo "GIT_SHA=${GIT_SHA:-unset} NEXT_PUBLIC_GIT_SHA=${NEXT_PUBLIC_GIT_SHA:-unset} GIT_COMMIT=${GIT_COMMIT:-unset}"' 2>/dev/null || echo "(env read failed)"
