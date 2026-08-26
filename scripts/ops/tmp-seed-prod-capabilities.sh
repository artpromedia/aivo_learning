#!/usr/bin/env bash
# Seed CLERK_METHOD_CAPABILITIES into the production Vault identity doc.
# Mirrors seed-clerk-vault.yml: verify against the LIVE instance first,
# write only on verifier exit 0. No key material is ever printed.
set -euo pipefail
NS_APP=aivo-prod
VAULT_DOC=secret/aivo-prod/identity
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"

vault_get() {
  { printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c \
    'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field='"$1"' '"$VAULT_DOC" | tr -d '\r'
}

echo "reading production Clerk fields from Vault (lengths only):"
export AIVO_SECRET_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="$(vault_get NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)"
export AIVO_SECRET_CLERK_SECRET_KEY="$(vault_get CLERK_SECRET_KEY)"
export AIVO_SECRET_CLERK_JWT_KEY="$(vault_get CLERK_JWT_KEY)"
echo "  pk len=${#AIVO_SECRET_NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY} sk len=${#AIVO_SECRET_CLERK_SECRET_KEY} pem len=${#AIVO_SECRET_CLERK_JWT_KEY}"

# Committed production posture (values-production.yaml)
export CLERK_SMS_ENABLED=true
export CLERK_SOCIAL_ENABLED=true
export AIVO_EXPECT_WEB_ORIGIN=https://app.aivolearning.com

echo "running verifier against the live instance..."
python3 /tmp/clerk_verify_instance.py --capabilities-out=/tmp/clerk-method-capabilities.json
echo "verifier PASSED - manifest written."

MANIFEST="$(python3 -c 'import json;print(json.dumps(json.load(open("/tmp/clerk-method-capabilities.json")),separators=(",",":")))')"
{ printf '%s\n' "$T"; printf '%s' "$MANIFEST"; } | kubectl -n vault exec -i vault-0 -- sh -c \
  'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv patch '"$VAULT_DOC"' CLERK_METHOD_CAPABILITIES=-' >/dev/null
RB_LEN="$(vault_get CLERK_METHOD_CAPABILITIES | wc -c)"
echo "vault patched: CLERK_METHOD_CAPABILITIES length=$RB_LEN"
rm -f /tmp/clerk-method-capabilities.json /tmp/clerk_verify_instance.py

echo "forcing ESO refresh..."
NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
for es in $(kubectl -n "$NS_APP" get externalsecret -o name | grep -E 'aivo-common-env|identity-svc'); do
  kubectl -n "$NS_APP" annotate "$es" force-sync="$NOW" --overwrite >/dev/null && echo "  annotated $es"
done
for i in $(seq 1 24); do
  HAS="$(kubectl -n "$NS_APP" get secret aivo-common-env -o go-template='{{ if index .data "CLERK_METHOD_CAPABILITIES" }}{{ len (index .data "CLERK_METHOD_CAPABILITIES") }}{{ else }}0{{ end }}')"
  [ "$HAS" != "0" ] && { echo "aivo-common-env now carries CLERK_METHOD_CAPABILITIES (b64 len=$HAS)"; break; }
  sleep 5
done
[ "$HAS" != "0" ] || { echo "ERROR: Secret never picked up the field"; exit 1; }

echo "restarting consumers..."
kubectl -n "$NS_APP" rollout restart deployment/web-learner deployment/identity-svc
kubectl -n "$NS_APP" rollout status deployment/web-learner --timeout=300s
kubectl -n "$NS_APP" rollout status deployment/identity-svc --timeout=300s
echo "DONE - production web-learner is Ready with the capability manifest."
