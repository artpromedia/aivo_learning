#!/usr/bin/env bash
# Is Vault reachable from outside the cluster (GitHub runners)?
set -uo pipefail
echo "=== vault namespace services ==="
kubectl -n vault get svc -o wide 2>/dev/null
echo "=== vault ingresses ==="
kubectl -n vault get ingress 2>/dev/null || echo "(none)"
echo "=== any ingress mentioning vault anywhere ==="
kubectl get ingress -A 2>/dev/null | grep -i vault || echo "(none)"
echo "=== does vault.aivolearning.com resolve? ==="
getent hosts vault.aivolearning.com || echo "NXDOMAIN"
echo "=== prod clerk custom domain resolves (gate host)? ==="
getent hosts clerk.aivolearning.com | head -2 || echo "NXDOMAIN"
echo "=== gate probe: prod /v1/environment reachable? ==="
curl -s -m 10 -o /tmp/env.out -w "HTTP %{http_code}\n" "https://clerk.aivolearning.com/v1/environment"
head -c 200 /tmp/env.out; echo
