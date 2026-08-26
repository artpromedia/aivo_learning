#!/usr/bin/env bash
# Reproduce J14's suspend_tenant 500 and capture the real error from pod logs.
set -uo pipefail
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
FT="$({ printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=FIXTURE_AUTH_TOKEN secret/aivo-staging/internal-auth' | tr -d '\r\n')"
BASE="https://staging.aivolearning.com/api/bff/identity/api/__test__"
EMAIL="j14repro+clerk_test@aivolearning.com"
echo "=== 1. seed cohort user ==="
curl -s -m 15 -X POST -H "x-fixture-auth: $FT" -H "content-type: application/json" \
  -d "{\"kind\":\"pre_clerk_parent\",\"email\":\"$EMAIL\"}" "$BASE/clerk-cohort"; echo
echo "=== 2. suspend_tenant (J14's call) ==="
curl -s -m 15 -o /tmp/j14.out -w "HTTP %{http_code}\n" -X POST -H "x-fixture-auth: $FT" -H "content-type: application/json" \
  -d "{\"kind\":\"suspend_tenant\",\"email\":\"$EMAIL\"}" "$BASE/clerk-cohort"
head -c 300 /tmp/j14.out; echo
echo "=== 3. pod logs (all replicas, last 2m, error context) ==="
kubectl -n aivo-staging logs -l app.kubernetes.io/name=identity-svc --all-containers --prefix --since=2m --tail=5000 2>/dev/null \
  | grep -Ei "error|42[0-9P][0-9]{2}|constraint|column|suspend" | grep -vi http_request | tail -n 15
echo "=== 4. actual staging DB: tenants.status exists? ==="
kubectl -n aivo-staging exec deploy/identity-svc -- node -e '
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const cols = await sql`select column_name, data_type from information_schema.columns where table_name = ${"tenants"} and column_name in (${"status"}, ${"auth_provider"})`;
  for (const c of cols) console.log("col:", c.column_name, c.data_type);
  const cons = await sql`select conname, pg_get_constraintdef(oid) as def from pg_constraint where conrelid = ${"tenants"}::regclass and pg_get_constraintdef(oid) ilike ${"%status%"}`;
  for (const c of cons) console.log("constraint:", c.conname, "=>", c.def);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
