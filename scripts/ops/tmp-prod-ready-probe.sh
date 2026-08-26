#!/usr/bin/env bash
set -uo pipefail
NS=aivo-prod
POD=web-learner-7ddc58b75-8x8xt
echo "===READY-BODY==="
kubectl -n "$NS" exec "$POD" -- sh -c 'wget -qO- -T 8 http://127.0.0.1:3000/api/ready 2>&1; echo; echo "wget-exit=$?"' | head -c 1500
echo
echo "===LOGS-TAIL==="
kubectl -n "$NS" logs "$POD" --tail=60 2>&1 | tail -c 5000
