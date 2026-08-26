#!/usr/bin/env bash
# READ-ONLY: replicate family-svc's ownership read under RLS + inspect policies
# for references to the enum type migration 0230 dropped.
set -uo pipefail
kubectl -n aivo-staging exec deploy/family-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  console.log("== whoami =="); console.log(JSON.stringify(await sql.unsafe("SELECT current_user, current_setting(\$\$is_superuser\$\$, true) AS su")));
  console.log("== learners policies ==");
  const pol = await sql.unsafe("SELECT polname, pg_get_expr(polqual, polrelid) AS qual FROM pg_policy WHERE polrelid = \$\$learners\$\$::regclass");
  for (const r of pol) console.log("  " + r.polname + ": " + String(r.qual).slice(0, 300));
  console.log("== enum leftovers ==");
  const en = await sql.unsafe("SELECT typname FROM pg_type WHERE typname LIKE \$\$%tenant%\$\$");
  console.log(JSON.stringify(en));
  console.log("== the exact ownership read under RLS ==");
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe("SET LOCAL app.tenant_id = \$\$95ed32af-7e43-4e07-b53e-2f96889afc7b\$\$");
      const rows = await tx.unsafe("SELECT id FROM learners WHERE id = \$\$11a5f7d4-1bf3-4097-90fa-0d18efed3c53\$\$ AND parent_id = \$\$011152a5-927e-44e8-a6e3-ef751e4e5c01\$\$ LIMIT 1");
      console.log("RLS read OK, rows=" + rows.length);
    });
  } catch (e) { console.log("RLS read THREW: " + e.message + " code=" + (e.code ?? "?")); }
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
