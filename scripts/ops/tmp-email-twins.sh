#!/usr/bin/env bash
# READ-ONLY: are there email-alias twins of the fixture parent (gmail dots /
# plus tags / case) that /api/auth/token could resolve instead?
set -uo pipefail
kubectl -n aivo-staging exec deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const rows = await sql.unsafe(
    "SELECT id, email, role, tenant_id, created_at::date AS created, deactivated_at IS NOT NULL AS deactivated " +
    "FROM users WHERE replace(split_part(lower(email), \$\$@\$\$, 1), \$\$.\$\$, \$\$\$\$) LIKE \$\$%iamofemeofem%\$\$ " +
    "   OR lower(email) LIKE \$\$%iamofeme%\$\$ ORDER BY created_at");
  console.log("== candidate parent rows:", rows.length);
  for (const r of rows) console.log("  " + JSON.stringify(r));
  for (const r of rows) {
    const kids = await sql.unsafe("SELECT count(*)::int AS n FROM learners WHERE parent_id = \$\$" + r.id + "\$\$");
    console.log("  learners of " + r.id.slice(0,8) + " (" + r.email + "): " + kids[0].n);
  }
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
