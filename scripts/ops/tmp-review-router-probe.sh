#!/usr/bin/env bash
# Who serves /api/auth/clerk/review on the app host — the Next bridge or identity-svc directly?
set -uo pipefail
echo "=== prod ingress rules mentioning /api/auth ==="
kubectl -n aivo-prod get ingress -o yaml | grep -B6 -A8 "api/auth" | head -n 60
echo "=== POST with no auth: who answers? ==="
curl -s -m 10 -o /tmp/rv.out -D /tmp/rv.hdr -w "HTTP %{http_code}\n" -X POST https://app.aivolearning.com/api/auth/clerk/review -H "content-type: application/json" -d '{}'
grep -Ei "^(server|x-powered-by|x-request-id|x-nextjs)" /tmp/rv.hdr; head -c 200 /tmp/rv.out; echo
echo "=== control: exchange path headers (known identity-svc direct?) ==="
curl -s -m 10 -o /dev/null -D /tmp/ex.hdr -w "HTTP %{http_code}\n" -X POST https://app.aivolearning.com/api/auth/clerk/session -H "content-type: application/json" -d '{}'
grep -Ei "^(server|x-powered-by|x-request-id|x-nextjs)" /tmp/ex.hdr
echo "=== staging comparison: same POST ==="
curl -s -m 10 -o /tmp/rvs.out -w "HTTP %{http_code}\n" -X POST https://staging.aivolearning.com/api/auth/clerk/review -H "content-type: application/json" -d '{}'
head -c 200 /tmp/rvs.out; echo
echo "=== staging ingress /api/auth rules ==="
kubectl -n aivo-staging get ingress -o yaml | grep -B6 -A8 "api/auth" | head -n 40
