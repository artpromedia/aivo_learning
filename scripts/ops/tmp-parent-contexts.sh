#!/usr/bin/env bash
# READ-ONLY: does the Maestro parent carry extra contexts/roles/links that
# could change its minted tenant or the BFF's forwarded context?
set -uo pipefail
kubectl -n aivo-staging exec deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const uid = "011152a5-927e-44e8-a6e3-ef751e4e5c01";
  const tables = await sql.unsafe("SELECT table_name FROM information_schema.tables WHERE table_schema=\$\$public\$\$ AND (table_name LIKE \$\$%role%\$\$ OR table_name LIKE \$\$%context%\$\$ OR table_name LIKE \$\$%member%\$\$ OR table_name LIKE \$\$%workspace%\$\$)");
  console.log("candidate tables:", tables.map(t => t.table_name).join(", "));
  for (const t of tables.map(x => x.table_name)) {
    try {
      const cols = await sql.unsafe("SELECT column_name FROM information_schema.columns WHERE table_name=\$\$" + t + "\$\$ AND column_name IN (\$\$user_id\$\$,\$\$tenant_id\$\$,\$\$role\$\$,\$\$status\$\$,\$\$is_active\$\$,\$\$active\$\$)");
      if (!cols.some(c => c.column_name === "user_id")) continue;
      const rows = await sql.unsafe("SELECT * FROM " + t + " WHERE user_id = \$\$" + uid + "\$\$ LIMIT 5");
      if (rows.length) {
        console.log("== " + t + " (" + rows.length + ")");
        for (const r of rows) console.log("  " + JSON.stringify(r).slice(0, 260));
      }
    } catch (e) { /* skip tables without user_id */ }
  }
  const me = await sql.unsafe("SELECT id, role, tenant_id, deactivated_at, must_change_password, mfa_enabled FROM users WHERE id = \$\$" + uid + "\$\$");
  console.log("users row:", JSON.stringify(me[0]));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
