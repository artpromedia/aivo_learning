#!/usr/bin/env bash
# Rollout completeness: every prod deployment's image tag + readiness, and
# tutor/learning health shape straight from the pods (BFF may reshape it).
set -uo pipefail
echo "=== rollout status (identity, tutor, learning, family, web-learner) ==="
for d in identity-svc tutor-svc learning-svc family-svc web-learner; do
  kubectl -n aivo-prod rollout status deploy/$d --timeout=5s >/dev/null 2>&1 \
    && echo "  $d: rollout complete" || echo "  $d: STILL ROLLING"
done
echo "=== pod images (tutor/learning) ==="
kubectl -n aivo-prod get pods -l 'app.kubernetes.io/name in (tutor-svc,learning-svc)' \
  -o jsonpath='{range .items[*]}{.metadata.labels.app\.kubernetes\.io/name}{"  ready="}{.status.containerStatuses[0].ready}{"  "}{.spec.containers[0].image}{"\n"}{end}' 2>/dev/null \
  || kubectl -n aivo-prod get pods -o wide | grep -E "tutor|learning"
echo "=== tutor health direct from pod ==="
kubectl -n aivo-prod exec deploy/tutor-svc -- sh -c 'wget -q -O- http://127.0.0.1:${PORT:-3000}/health 2>/dev/null || curl -s -m 5 http://127.0.0.1:${PORT:-3000}/health' 2>/dev/null | head -c 250; echo
echo "=== learning health direct from pod ==="
kubectl -n aivo-prod exec deploy/learning-svc -- sh -c 'wget -q -O- http://127.0.0.1:${PORT:-3000}/health 2>/dev/null || curl -s -m 5 http://127.0.0.1:${PORT:-3000}/health' 2>/dev/null | head -c 250; echo
echo "=== GIT_SHA env in tutor/learning pods ==="
kubectl -n aivo-prod exec deploy/tutor-svc -- sh -c 'echo "tutor GIT_SHA=${GIT_SHA:-unset}"' 2>/dev/null
kubectl -n aivo-prod exec deploy/learning-svc -- sh -c 'echo "learning GIT_SHA=${GIT_SHA:-unset}"' 2>/dev/null
