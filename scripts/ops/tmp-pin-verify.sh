#!/usr/bin/env bash
# READ-ONLY: Jayden's PIN credential state after the re-set.
set -uo pipefail
kubectl -n aivo-prod exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const cred = await sql.unsafe("SELECT learner_user_id, failed_attempts, locked_until, left(pin_hash, 10) AS scheme, created_at, updated_at FROM learner_pin_credentials WHERE learner_user_id = \$\$b9a8251c-2045-4ba4-aff3-dc69e43a8992\$\$");
  console.log("credential:", JSON.stringify(cred[0] ?? null));
  const audit = await sql.unsafe("SELECT event_type, created_at FROM audit_events WHERE user_id = \$\$b9a8251c-2045-4ba4-aff3-dc69e43a8992\$\$ ORDER BY created_at DESC LIMIT 3");
  for (const a of audit) console.log("audit:", a.event_type, String(a.created_at).slice(0, 24));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
