#!/usr/bin/env bash
# Post-deploy functional proof: identity on the new release AND Clerk keys verifying.
set -uo pipefail
echo "=== raw identity health via BFF (first 200 bytes) ==="
curl -s -m 8 https://aivolearning.com/api/bff/identity/health | head -c 200; echo
echo "=== identity-svc pods: image tag + readiness ==="
kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{range .items[*]}{.metadata.name}{"  ready="}{.status.containerStatuses[0].ready}{"  "}{.spec.containers[0].image}{"\n"}{end}'
echo "=== exchange refusal shape (garbage Clerk token -> deterministic 4xx, NOT 503 keys-missing) ==="
curl -s -m 10 -o /tmp/exch.out -w "HTTP %{http_code}\n" -X POST https://aivolearning.com/api/auth/clerk/session \
  -H "content-type: application/json" -d '{"token":"eyJhbGciOiJSUzI1NiJ9.invalid.invalid"}'
head -c 300 /tmp/exch.out; echo
echo "=== web + all fixture-surface shas ==="
for s in "" "bff/identity/" "bff/family/" "bff/tutor/" "bff/learning/"; do
  path="api/${s}health"
  sha=$(curl -s -m 8 "https://aivolearning.com/${path}" | python3 -c 'import json,sys
try:
    d=json.load(sys.stdin)
    print(d.get("sha") or (d.get("data") or {}).get("sha") or "none")
except Exception:
    print("unparseable")')
  echo "  /${path}: ${sha}"
done
