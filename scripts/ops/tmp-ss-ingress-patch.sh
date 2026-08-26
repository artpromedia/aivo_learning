#!/usr/bin/env bash
# Live-patch prod ingress: /api/auth/session/status -> web-learner (Next owns it).
set -euo pipefail
kubectl -n aivo-prod get ingress aivo-web-ingress -o json > /tmp/ing3.json
if grep -q "/api/auth/session/status" /tmp/ing3.json; then
  echo "already present"
else
  IDX="$(python3 - <<'PY'
import json
o = json.load(open("/tmp/ing3.json"))
for i, r in enumerate(o["spec"]["rules"]):
    if r["host"] == "app.aivolearning.com":
        print(i)
        break
PY
)"
  kubectl -n aivo-prod patch ingress aivo-web-ingress --type=json -p "[
    {\"op\": \"add\", \"path\": \"/spec/rules/${IDX}/http/paths/0\", \"value\": {
      \"path\": \"/api/auth/session/status\",
      \"pathType\": \"Prefix\",
      \"backend\": {\"service\": {\"name\": \"web-learner\", \"port\": {\"number\": 3000}}}
    }}
  ]"
fi
sleep 8
curl -s -m 10 -o /tmp/ss.out -w "GET /api/auth/session/status -> HTTP %{http_code}\n" https://app.aivolearning.com/api/auth/session/status
head -c 160 /tmp/ss.out; echo
