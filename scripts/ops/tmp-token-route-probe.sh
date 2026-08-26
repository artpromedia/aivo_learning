#!/usr/bin/env bash
# A/B round 2: same throwaway account, but the token comes from the REAL
# /api/auth/token route (what the preflight uses). Does detail 403 now?
set -uo pipefail
BASE="https://staging.aivolearning.com"
EMAIL="probe-bff-403+e2e@aivolearning.com"
LID="facc053e-69a7-4d5f-b36c-95e9cc772ef5"

echo "== 1. native token sign-in =="
R=$(curl -s -m 20 -X POST -H "content-type: application/json" -H "x-client-platform: ios" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"Probe403!aA1\"}" "$BASE/api/auth/token")
echo "$R" | head -c 200; echo
TOK=$(echo "$R" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("data",{}).get("accessToken",""))')
echo "token_len=${#TOK}"
python3 - "$TOK" <<'PY'
import base64,json,sys
t=sys.argv[1]
if t:
    p=t.split(".")[1]; p+="="*(-len(p)%4)
    c=json.loads(base64.urlsafe_b64decode(p))
    print("claims keys:", sorted(c.keys()))
    print("tenantId:", c.get("tenantId"), "role:", c.get("role"), "token_use:", c.get("token_use"))
PY

echo "== 2. detail via PUBLIC BFF with the token-route bearer =="
curl -s -m 20 -o /tmp/d2.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-client-platform: ios" \
  "$BASE/api/bff/family/api/family/learners/$LID/detail"
head -c 200 /tmp/d2.json; echo

echo "== 3. users/me with same bearer (preflight passed this) =="
curl -s -m 20 -o /tmp/me2.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-client-platform: ios" \
  "$BASE/api/bff/identity/api/users/me"
head -c 160 /tmp/me2.json; echo
