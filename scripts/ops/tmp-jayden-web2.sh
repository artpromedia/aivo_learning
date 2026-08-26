#!/usr/bin/env bash
# READ-ONLY take 2: web-learner pod, find the bundled postgres driver.
set -uo pipefail
POD=$(kubectl -n aivo-prod get pods -o name | grep "web-learner" | head -1)
echo "pod: $POD"
kubectl -n aivo-prod exec -i "${POD#pod/}" -- sh -c '
PGMOD=$(find / -maxdepth 7 -type d \( -name postgres -o -name pg \) -path "*node_modules*" 2>/dev/null | grep -vE "pg-|/dist/" | head -3)
echo "candidates:"; echo "$PGMOD"
FIRST=$(echo "$PGMOD" | head -1)
[ -z "$FIRST" ] && { echo "NO DRIVER FOUND"; env | grep -iE "^DATABASE_URL=" | sed "s/:[^:@]*@/:***@/" | head -1; exit 0; }
PGMOD="$FIRST" node - <<JS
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
