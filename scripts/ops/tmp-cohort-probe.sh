#!/usr/bin/env bash
set -uo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
FT="$({ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=FIXTURE_AUTH_TOKEN secret/aivo-staging/internal-auth' | tr -d '\r\n')"
echo "token len: ${#FT}"
probe() {
  local method="$1" path="$2" data="${3:-}"
  local args=(-s -o /tmp/p.out -w "%{http_code}" -m 10 -X "$method" -H "x-fixture-auth: $FT" -H "content-type: application/json")
  [ -n "$data" ] && args+=(-d "$data")
  local code
  code="$(curl "${args[@]}" "https://staging.aivolearning.com/api/bff/identity/api/__test__$path")"
  echo "$method $path -> $code $(head -c 160 /tmp/p.out)"
}
probe GET /health
probe GET /clerk-state?email=e2e%2Bclerk_test%40aivolearning.com
probe POST /clerk-cohort '{"kind":"pre_clerk_parent","email":"probe+clerk_test@aivolearning.com"}'
