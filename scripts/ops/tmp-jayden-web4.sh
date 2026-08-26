#!/usr/bin/env bash
# READ-ONLY take 4: introspect web-store learners columns, then fetch Jayden.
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
  const cols = await sql.unsafe("SELECT column_name FROM information_schema.columns WHERE table_name = \$\$learners\$\$ ORDER BY ordinal_position");
  console.log("learners columns:", cols.map(c => c.column_name).join(","));
  const rows = await sql.unsafe("SELECT * FROM learners WHERE id = \$\$df472882-4ace-412f-89ce-223d7811fe01\$\$");
  console.log("jayden rows:", rows.length);
  for (const r of rows) console.log(JSON.stringify(r).slice(0, 500));
  const anyGuard = await sql.unsafe("SELECT id FROM learners WHERE \$\$5f9533df-c316-490c-95d2-bc7122ae0993\$\$ = ANY(guardian_ids) LIMIT 5").catch(e => "guardian query failed: " + e.message);
  console.log("guarded-by-parent:", JSON.stringify(anyGuard));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
' <<< "$WEB_DB"
