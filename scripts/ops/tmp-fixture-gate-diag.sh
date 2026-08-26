#!/usr/bin/env bash
# Why is the web fixture surface dark? Live env of staging web-learner + the
# services' expected token fingerprint (sha256 prefix only, never the value).
set -uo pipefail
echo "=== staging web-learner env (gate axes) ==="
kubectl -n aivo-staging exec deploy/web-learner -- sh -c \
  'echo "WEB_TEST_MODE=${WEB_TEST_MODE:-unset}"; echo "AIVO_DEPLOY_ENV=${AIVO_DEPLOY_ENV:-unset}"; v=${FIXTURE_AUTH_TOKEN:-}; if [ -n "$v" ]; then printf "FIXTURE_AUTH_TOKEN: len=%s\n" "${#v}"; else echo "FIXTURE_AUTH_TOKEN: unset"; fi'
echo "=== aivo-web-flags configmap (live) ==="
kubectl -n aivo-staging get configmap aivo-web-flags -o jsonpath='{.data.WEB_TEST_MODE}{" / "}{.data.AIVO_DEPLOY_ENV}{"\n"}' 2>/dev/null || echo "(configmap missing)"
echo "=== identity-svc expected token fingerprint ==="
kubectl -n aivo-staging exec deploy/identity-svc -- node -e 'const c=require("crypto");const v=process.env.FIXTURE_AUTH_TOKEN||"";console.log("len="+v.length,"sha256="+c.createHash("sha256").update(v).digest("hex").slice(0,12))'
echo "=== Vault internal-auth token fingerprint ==="
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
{ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; vault kv get -field=FIXTURE_AUTH_TOKEN secret/aivo-staging/internal-auth' | tr -d '\r\n' | python3 -c 'import sys,hashlib;v=sys.stdin.read();print("len="+str(len(v)),"sha256="+hashlib.sha256(v.encode()).hexdigest()[:12])'
