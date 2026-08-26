#!/usr/bin/env bash
# Operator mirror: create the web-store learners row for Jayden that the
# guardian-scope fix would create on next read. Canonical facts from the
# family DB; write to the web DB. Idempotent (ON CONFLICT DO NOTHING + append).
set -uo pipefail
POD=$(kubectl -n aivo-prod get pods -o name | grep "web-learner" | head -1)
WEB_DB="$(kubectl -n aivo-prod exec "${POD#pod/}" -- printenv DATABASE_URL)"
kubectl -n aivo-prod exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
read -r WEB_DB
PGMOD="$PGMOD" WEB_DB="$WEB_DB" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const fam = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const [j] = await fam.unsafe("SELECT id, tenant_id, name, grade_level, parent_id FROM learners WHERE id = \$\$df472882-4ace-412f-89ce-223d7811fe01\$\$");
  if (!j) { console.log("family row missing — abort"); process.exit(1); }
  console.log("canonical:", JSON.stringify({ id: j.id, tenant: j.tenant_id, name: j.name, grade: j.grade_level, parent: j.parent_id }));
  await fam.end();
  const web = postgres(process.env.WEB_DB, { max: 1, prepare: false });
  const name = String(j.name ?? "Learner").trim().split(/\s+/);
  const first = name[0] || "Learner"; const last = name.slice(1).join(" ");
  await web.unsafe(
    "INSERT INTO learners (id, tenant_id, first_name, last_name" + (j.grade_level ? ", grade" : "") + ", guardian_ids) VALUES (" +
    "\$\$" + j.id + "\$\$, \$\$" + j.tenant_id + "\$\$, \$\$" + first + "\$\$, \$\$" + last + "\$\$" +
    (j.grade_level ? ", \$\$" + j.grade_level + "\$\$" : "") +
    ", ARRAY[\$\$" + j.parent_id + "\$\$]::text[]) ON CONFLICT (id) DO NOTHING");
  const [after] = await web.unsafe("SELECT id, tenant_id, first_name, guardian_ids FROM learners WHERE id = \$\$" + j.id + "\$\$");
  console.log("web-store after:", JSON.stringify(after));
  await web.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
' <<< "$WEB_DB"
