#!/usr/bin/env bash
# Patch the LIVE prod ingress: insert /api/auth/clerk/review -> web-learner
# beside the /session carve-out on the app host. Targeted JSON patch — the
# live object carries drift rules a full apply would destroy.
set -euo pipefail
kubectl -n aivo-prod get ingress aivo-web-ingress -o json > /tmp/ing2.json
IDX_RULE="$(python3 - <<'PY'
import json
o = json.load(open("/tmp/ing2.json"))
for i, r in enumerate(o["spec"]["rules"]):
    if r["host"] == "app.aivolearning.com":
        print(i)
        break
PY
)"
echo "app host rule index: $IDX_RULE"
# Refuse to double-insert.
if grep -q "/api/auth/clerk/review" /tmp/ing2.json; then
  echo "path already present — nothing to do"
else
  kubectl -n aivo-prod patch ingress aivo-web-ingress --type=json -p "[
    {\"op\": \"add\", \"path\": \"/spec/rules/${IDX_RULE}/http/paths/0\", \"value\": {
      \"path\": \"/api/auth/clerk/review\",
      \"pathType\": \"Prefix\",
      \"backend\": {\"service\": {\"name\": \"web-learner\", \"port\": {\"number\": 3000}}}
    }}
  ]"
fi
echo "=== verify: GET should now be Next's 405 (Allow: POST), not Fastify's 404 ==="
sleep 8
curl -s -m 10 -o /tmp/rg.out -D /tmp/rg.hdr -w "GET -> HTTP %{http_code}\n" https://app.aivolearning.com/api/auth/clerk/review
grep -i "^allow" /tmp/rg.hdr || true
head -c 160 /tmp/rg.out; echo
curl -s -m 10 -o /tmp/rp.out -w "POST(no session) -> HTTP %{http_code}\n" -X POST https://app.aivolearning.com/api/auth/clerk/review -H "content-type: application/json" -d '{}'
head -c 160 /tmp/rp.out; echo
