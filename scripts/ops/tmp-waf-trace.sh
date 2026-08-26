#!/usr/bin/env bash
set -uo pipefail
echo "=== ingress-nginx: exchange-path requests (60m) ==="
kubectl -n ingress-nginx logs -l app.kubernetes.io/component=controller --since=60m --tail=100000 2>/dev/null \
  | grep "/api/auth/clerk/session" | tail -n 12
echo
echo "=== ingress-nginx: modsecurity denials (60m) ==="
kubectl -n ingress-nginx logs -l app.kubernetes.io/component=controller --since=60m --tail=100000 2>/dev/null \
  | grep -Ei "modsecurity|anomaly|denied" | tail -n 12
