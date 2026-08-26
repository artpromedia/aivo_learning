#!/usr/bin/env bash
# Probe the WEB fixture status route with the CORRECT Vault token and a WRONG one.
set -uo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
FT="$({ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=FIXTURE_AUTH_TOKEN secret/aivo-staging/internal-auth' | tr -d '\r\n')"
echo "=== web /api/__test__/status with CORRECT token ==="
curl -s -m 10 -o /tmp/ws1.out -w "HTTP %{http_code}\n" -H "x-fixture-auth: $FT" https://staging.aivolearning.com/api/__test__/status
head -c 200 /tmp/ws1.out; echo
echo "=== web /api/__test__/status with WRONG token ==="
curl -s -m 10 -o /tmp/ws2.out -w "HTTP %{http_code}\n" -H "x-fixture-auth: definitely-wrong" https://staging.aivolearning.com/api/__test__/status
head -c 120 /tmp/ws2.out; echo
echo "=== identity via BFF with CORRECT token (control) ==="
curl -s -m 10 -o /tmp/ws3.out -w "HTTP %{http_code}\n" -H "x-fixture-auth: $FT" https://staging.aivolearning.com/api/bff/identity/api/__test__/status
head -c 200 /tmp/ws3.out; echo
