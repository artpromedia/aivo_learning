#!/usr/bin/env bash
# Print ONLY the requested field from prod Vault identity doc (piped into gh secret set).
set -euo pipefail
FIELD="$1"
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
{ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c \
  "read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=${FIELD} secret/aivo-prod/identity"
