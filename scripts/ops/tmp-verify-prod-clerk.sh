#!/usr/bin/env bash
# Check-only: re-run the Clerk verifier against production. Writes NOTHING.
set -euo pipefail
VAULT_DOC=secret/aivo-prod/identity
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
vault_get() {
  { printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c \
    'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field='"$1"' '"$VAULT_DOC" | tr -d '\r'
}
export AIVO_SECRET_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="$(vault_get NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)"
export AIVO_SECRET_CLERK_SECRET_KEY="$(vault_get CLERK_SECRET_KEY)"
export AIVO_SECRET_CLERK_JWT_KEY="$(vault_get CLERK_JWT_KEY)"
export CLERK_SMS_ENABLED=true CLERK_SOCIAL_ENABLED=true
export AIVO_EXPECT_WEB_ORIGIN=https://app.aivolearning.com
python3 /tmp/clerk_verify_instance.py --capabilities-out=/tmp/manifest-check.json
rm -f /tmp/manifest-check.json
