#!/usr/bin/env bash
# A/B probe: does the learner-detail 403 come from the BFF hop or family-svc?
set -uo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
FT="$({ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=FIXTURE_AUTH_TOKEN secret/aivo-staging/internal-auth' | tr -d '\r\n')"
BASE="https://staging.aivolearning.com"
EMAIL="probe-bff-403+e2e@aivolearning.com"

echo "== 1. seed throwaway parent =="
SEED=$(curl -s -m 20 -X POST -H "x-fixture-auth: $FT" -H "content-type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"Probe403!aA1\"}" "$BASE/api/bff/identity/api/__test__/seed-parent")
UID1=$(echo "$SEED" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("userId",""))')
TEN=$(echo "$SEED" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("tenantId",""))')
TOK=$(echo "$SEED" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("accessToken",""))')
echo "userId=$UID1 tenant=$TEN token_len=${#TOK}"

echo "== 2. seed learner =="
L=$(curl -s -m 20 -X POST -H "x-fixture-auth: $FT" -H "content-type: application/json" \
  -d "{\"parentUserId\":\"$UID1\",\"tenantId\":\"$TEN\"}" "$BASE/api/bff/identity/api/__test__/seed-learner")
LID=$(echo "$L" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("learnerId",""))')
echo "learnerId=$LID"

echo "== 3. detail via PUBLIC BFF =="
curl -s -m 20 -o /tmp/bffdetail.json -w "HTTP %{http_code}\n" -H "authorization: Bearer $TOK" -H "x-client-platform: ios" \
  "$BASE/api/bff/family/api/family/learners/$LID/detail"
head -c 220 /tmp/bffdetail.json; echo

echo "== 4. detail DIRECT to family-svc in-cluster =="
FS_PORT=$(kubectl -n aivo-staging get svc family-svc -o jsonpath='{.spec.ports[0].port}')
kubectl -n aivo-staging exec deploy/identity-svc -- sh -c "wget -q -O- --header='authorization: Bearer $TOK' 'http://family-svc.aivo-staging.svc.cluster.local:$FS_PORT/api/family/learners/$LID/detail' 2>&1 | head -c 220; echo; echo direct_rc=\$?"

echo "== 5. same reads for the MAESTRO learner under ITS parent claims are NOT probed (no creds) — compare shapes above =="
echo "== 6. ingress bff mapping =="
kubectl -n aivo-staging get ingress -o jsonpath='{range .items[*]}{range .spec.rules[*]}{range .http.paths[*]}{.path}{" -> "}{.backend.service.name}{"\n"}{end}{end}{end}' | grep -E "bff|family|parent" | head -10
