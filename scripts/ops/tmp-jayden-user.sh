#!/usr/bin/env bash
# Backfill the missing LEARNER users row for legacy learner Jayden and link it.
# Exactly what the code fix will automate; additive + idempotent.
set -uo pipefail
kubectl -n aivo-prod exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const [j] = await sql.unsafe("SELECT id, user_id, tenant_id, name FROM learners WHERE id = \$\$df472882-4ace-412f-89ce-223d7811fe01\$\$");
  if (!j) { console.log("learner missing"); process.exit(1); }
  if (j.user_id) { console.log("already linked:", j.user_id); process.exit(0); }
  const [u] = await sql.unsafe(
    "INSERT INTO users (tenant_id, name, role, email_verified, mfa_enabled) VALUES (\$\$" + j.tenant_id + "\$\$, \$\$" + String(j.name ?? "Learner").replace(/\\$/g, "") + "\$\$, \$\$LEARNER\$\$, false, false) RETURNING id");
  await sql.unsafe("UPDATE learners SET user_id = \$\$" + u.id + "\$\$ WHERE id = \$\$" + j.id + "\$\$");
  const [after] = await sql.unsafe("SELECT id, user_id FROM learners WHERE id = \$\$" + j.id + "\$\$");
  console.log("linked:", JSON.stringify(after));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
