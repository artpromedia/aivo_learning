#!/usr/bin/env bash
# Restore the J14 probe tenant to active (undo the repro suspension).
set -uo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
FT="$({ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=FIXTURE_AUTH_TOKEN secret/aivo-staging/internal-auth' | tr -d '\r\n')"
curl -s -m 15 -X POST -H "x-fixture-auth: $FT" -H "content-type: application/json" \
  -d '{"kind":"suspend_tenant","email":"j14repro+clerk_test@aivolearning.com","restore":true}' \
  https://staging.aivolearning.com/api/bff/identity/api/__test__/clerk-cohort; echo
