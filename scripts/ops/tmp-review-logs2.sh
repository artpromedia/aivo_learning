#!/usr/bin/env bash
# Review-tap failure: both namespaces, proper tail depth.
set -uo pipefail
for ns in aivo-prod aivo-staging; do
  echo "=== [$ns] web-learner bridge (clerk-review) ==="
  kubectl -n "$ns" logs -l app.kubernetes.io/name=web-learner --all-containers --prefix --since=45m --tail=20000 2>/dev/null | grep -i "clerk-review" | tail -n 8
  echo "=== [$ns] identity-svc /api/auth/clerk/review requests ==="
  kubectl -n "$ns" logs -l app.kubernetes.io/name=identity-svc --all-containers --prefix --since=45m --tail=20000 2>/dev/null | grep -i "clerk/review" | tail -n 8
done
