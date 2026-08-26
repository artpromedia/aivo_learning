#!/usr/bin/env bash
# READ-ONLY: list staging Vault paths + check for MAESTRO fixture secrets, and
# verify the parent_id of the pair created by run #175.
set -uo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
echo "== vault staging paths =="
{ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; vault kv list -format=json secret/aivo-staging 2>/dev/null' | tr -d '\r'
echo "== e2e-ish paths: keys only (no values) =="
for p in e2e-fixtures e2e maestro fixtures mobile-e2e; do
  { printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c "read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; vault kv get -format=json secret/aivo-staging/$p 2>/dev/null" | tr -d '\r' | python3 -c 'import json,sys
try:
    d=json.load(sys.stdin); print(sorted(d["data"]["data"].keys()))
except Exception: pass' && echo "  ^ secret/aivo-staging/$p"
done
echo "== newest pair parent check =="
kubectl -n aivo-staging exec deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const rows = await sql.unsafe("SELECT id, parent_id, tenant_id, user_id IS NOT NULL AS has_user FROM learners WHERE id IN (\$\$51d1258f-1b83-464a-a34f-377aeb734c09\$\$,\$\$f82904bf-ff56-49b9-9b2b-1794fc44aa9d\$\$)");
  for (const r of rows) console.log(JSON.stringify(r));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
