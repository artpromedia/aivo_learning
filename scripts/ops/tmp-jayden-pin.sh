#!/usr/bin/env bash
# READ-ONLY: Jayden's user_id linkage + PIN credential state (prod).
set -uo pipefail
kubectl -n aivo-prod exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const [j] = await sql.unsafe("SELECT id, user_id, parent_id, tenant_id FROM learners WHERE id = \$\$df472882-4ace-412f-89ce-223d7811fe01\$\$");
  console.log("jayden learners row:", JSON.stringify(j));
  if (j && j.user_id) {
    const cred = await sql.unsafe("SELECT learner_user_id, failed_attempts, locked_until, created_at::date AS created FROM learner_pin_credentials WHERE learner_user_id = \$\$" + j.user_id + "\$\$");
    console.log("pin credential rows:", JSON.stringify(cred));
  } else {
    console.log("user_id NULL -> pin set was silently skipped; verify always answers Invalid learner");
  }
  const audit = await sql.unsafe("SELECT event_type, created_at, details FROM audit_events WHERE resource_id = \$\$df472882-4ace-412f-89ce-223d7811fe01\$\$ AND event_type LIKE \$\$%LEARNER%\$\$ ORDER BY created_at DESC LIMIT 4");
  for (const a of audit) console.log("audit:", a.event_type, String(a.created_at).slice(0, 19), JSON.stringify(a.details).slice(0, 120));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
