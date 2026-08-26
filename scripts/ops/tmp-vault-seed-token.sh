#!/usr/bin/env bash
# Vault listener scheme + a least-privilege token for the GitHub seed workflow.
# Prints ONLY non-secret facts + the new token LAST (piped into gh secret set).
set -euo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
echo "=== in-pod VAULT_ADDR scheme ===" >&2
kubectl -n vault exec vault-0 -- sh -c 'echo "$VAULT_ADDR"' >&2
echo "=== policy + token (github-clerk-seed-prod) ===" >&2
{ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c '
  read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1
  vault policy write github-clerk-seed-prod - >&2 <<EOF
path "secret/data/aivo-prod/*" {
  capabilities = ["create", "read", "update"]
}
path "secret/metadata/aivo-prod/*" {
  capabilities = ["read", "list"]
}
EOF
  # Periodic orphan token: renews on use, 32-day period, prod-seed scope only.
  vault token create -orphan -policy=github-clerk-seed-prod -period=768h \
    -display-name=gh-seed-clerk-prod -field=token
' | tr -d "\r\n"
