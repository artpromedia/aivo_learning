#!/usr/bin/env bash
# Print ONLY the token to stdout (piped into gh secret set locally; never logged).
set -euo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
{ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c \
  'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=FIXTURE_AUTH_TOKEN secret/aivo-staging/internal-auth' | tr -d '\r\n'
