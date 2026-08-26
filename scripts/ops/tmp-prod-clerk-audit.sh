#!/usr/bin/env bash
# Audit prod Clerk configuration: Vault doc fields vs live identity-svc env.
# Prints key NAMES, lengths and prefixes only — never values.
set -uo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
echo "=== Vault secret/aivo-prod/identity (clerk fields) ==="
{ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c '
  read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1
  vault kv get -format=json secret/aivo-prod/identity' | python3 -c '
import json,sys
d=json.load(sys.stdin)["data"]["data"]
for k in sorted(d):
    v=str(d[k])
    if "CLERK" in k or "clerk" in k:
        pfx = v[:8] if k.endswith("PUBLISHABLE_KEY") or v.startswith(("pk_","sk_","whsec")) else ("json:"+str(len(v)) if v.startswith("{") else "len")
        print(f"  {k}: len={len(v)} prefix={v[:7] if v[:3] in (chr(112)+chr(107)+chr(95),chr(115)+chr(107)+chr(95)) else (v[:12] if v.startswith(chr(123)) else chr(45))}")
'
echo "=== live prod identity-svc env (CLERK*) ==="
kubectl -n aivo-prod exec deploy/identity-svc -- sh -c 'env | grep -i clerk | while IFS== read -r k v; do printf "  %s: len=%s prefix=%.7s\n" "$k" "${#v}" "$v"; done | sort'
echo "=== live prod web-learner env (CLERK*) ==="
kubectl -n aivo-prod exec deploy/web-learner -- sh -c 'env | grep -i clerk | while IFS== read -r k v; do printf "  %s: len=%s prefix=%.7s\n" "$k" "${#v}" "$v"; done | sort' 2>/dev/null || echo "  (no web-learner env access)"
echo "=== prod health shas (current, pre-promotion) ==="
curl -s -m 8 https://aivolearning.com/api/health | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  web:", (d.get("data") or {}).get("sha") or d.get("sha"))' 2>/dev/null || echo "  web: unreadable"
curl -s -m 8 https://aivolearning.com/api/bff/identity/health | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  identity:", d.get("sha") or (d.get("data") or {}).get("sha"))' 2>/dev/null || echo "  identity: unreadable"
