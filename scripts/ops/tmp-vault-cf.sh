#!/usr/bin/env bash
set -u
TOKEN=$(python3 -c "import json;print(json.load(open('/root/vault-init.json'))['root_token'])")
vget() { kubectl -n vault exec vault-0 -- sh -c "VAULT_TOKEN=$TOKEN VAULT_SKIP_VERIFY=1 vault kv get -format=json $1 2>/dev/null"; }
for p in secret/aivo-prod/platform secret/aivo-prod/security secret/aivo-prod/observability; do
  echo "--- $p keys ---"
  vget "$p" | python3 -c "
import json,sys
try: d=json.load(sys.stdin)['data']['data']
except: print('  (absent)'); raise SystemExit
for k in sorted(d):
    v=str(d[k])
    print(' ', k, '(len', str(len(v))+')')"
done
