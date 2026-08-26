#!/usr/bin/env bash
# READ-ONLY: does the web-v2 store know learner df472882 (Jayden) and who guards it?
set -uo pipefail
echo "== prod web deployments =="
kubectl -n aivo-prod get deploy 2>/dev/null | grep -iE "web|app" | head -5
POD=$(kubectl -n aivo-prod get pods -o name | grep -E "web" | grep -v author | head -1)
echo "pod: $POD"
kubectl -n aivo-prod exec -i "${POD#pod/}" -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
if [ -z "$PGMOD" ]; then PGMOD=$(find /app -maxdepth 6 -type d -name postgres -path "*node_modules*" 2>/dev/null | head -1); fi
echo "PGMOD=$PGMOD"
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const rows = await sql.unsafe("SELECT id, tenant_id, guardian_ids, left(name,16) AS name, created_at::date AS created FROM learners WHERE id = \$\$df472882-4ace-412f-89ce-223d7811fe01\$\$");
  console.log("web-store learner rows:", rows.length);
  for (const r of rows) console.log(JSON.stringify(r));
  const parent = await sql.unsafe("SELECT id, tenant_id, role FROM users WHERE id = \$\$5f9533df-c316-490c-95d2-bc7122ae0993\$\$");
  console.log("web-store parent user:", JSON.stringify(parent[0] ?? null));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
