#!/usr/bin/env bash
set -uo pipefail
echo "=== ALL identity-svc pods: exchange calls (45m) ==="
kubectl -n aivo-prod logs -l app.kubernetes.io/name=identity-svc --all-containers --prefix --since=45m --tail=100000 2>/dev/null \
  | grep -E "/api/auth/clerk/(exchange|review)" | tail -n 15
echo
echo "=== ALL pods: resolution/review reasons (45m) ==="
kubectl -n aivo-prod logs -l app.kubernetes.io/name=identity-svc --all-containers --prefix --since=45m --tail=100000 2>/dev/null \
  | grep -Ei "identity_review|resolution|collision|adopt" | grep -vi http_request | tail -n 15
