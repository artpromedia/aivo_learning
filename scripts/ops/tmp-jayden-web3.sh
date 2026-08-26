#!/usr/bin/env bash
# READ-ONLY take 3: web DB via identity-svc pod's driver; URL never echoed.
set -uo pipefail
POD=$(kubectl -n aivo-prod get pods -o name | grep "web-learner" | head -1)
WEB_DB="$(kubectl -n aivo-prod exec "${POD#pod/}" -- printenv DATABASE_URL)"
kubectl -n aivo-prod exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
read -r WEB_DB
PGMOD="$PGMOD" WEB_DB="$WEB_DB" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.WEB_DB, { max: 1, prepare: false });
  const rows = await sql.unsafe("SELECT id, tenant_id, guardian_ids, left(name,16) AS name, created_at::date AS created FROM learners WHERE id = \$\$df472882-4ace-412f-89ce-223d7811fe01\$\$");
  console.log("web-store learner rows:", rows.length);
  for (const r of rows) console.log(JSON.stringify(r));
  const parent = await sql.unsafe("SELECT id, tenant_id, role FROM users WHERE id = \$\$5f9533df-c316-490c-95d2-bc7122ae0993\$\$");
  console.log("web-store parent user:", JSON.stringify(parent[0] ?? null));
  const byGuardian = await sql.unsafe("SELECT id, left(name,16) AS name FROM learners WHERE guardian_ids @> ARRAY[\$\$5f9533df-c316-490c-95d2-bc7122ae0993\$\$]::text[] LIMIT 5").catch(async () => await sql.unsafe("SELECT id, left(name,16) AS name FROM learners WHERE \$\$5f9533df-c316-490c-95d2-bc7122ae0993\$\$ = ANY(guardian_ids) LIMIT 5"));
  console.log("learners guarded by parent:", JSON.stringify(byGuardian));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
' <<< "$WEB_DB"
