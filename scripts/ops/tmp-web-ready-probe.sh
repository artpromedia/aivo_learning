#!/usr/bin/env bash
set -uo pipefail
NS=aivo-staging
echo "===RS==="
kubectl -n "$NS" get rs -l app=web-learner --sort-by=.metadata.creationTimestamp | tail -n 4
echo "===PODS==="
kubectl -n "$NS" get pods -l app=web-learner -o wide
POD="$(kubectl -n "$NS" get pods -l app=web-learner --sort-by=.metadata.creationTimestamp -o jsonpath='{.items[-1:].metadata.name}')"
echo "===POD=$POD==="
echo "===DEPLOY-IMAGE==="
kubectl -n "$NS" get deploy web-learner -o jsonpath='{.spec.template.spec.containers[0].image}'; echo
echo "===READY-RESPONSE==="
kubectl -n "$NS" exec "$POD" -- sh -c 'wget -qO- -T 8 http://127.0.0.1:3000/api/ready || echo "WGET-EXIT=$?"' 2>&1 | head -c 1500; echo
echo "===READYZ-VERBOSE==="
kubectl -n "$NS" exec "$POD" -- sh -c 'wget -qO- -T 8 "http://127.0.0.1:3000/api/ready?verbose=1" || true' 2>&1 | head -c 1500; echo
echo "===LOGS==="
kubectl -n "$NS" logs "$POD" --tail=50 2>&1 | tail -c 5000
