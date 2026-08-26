#!/usr/bin/env bash
# READ-ONLY take 5: the fixture parent's ACTUAL learners + why family-svc 403'd at 14:58.
set -uo pipefail
kubectl -n aivo-staging exec -i deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const parent = await sql.unsafe("SELECT id, tenant_id FROM users WHERE email = \$\$iamofemeofem@gmail.com\$\$");
  console.log("parent:", JSON.stringify(parent[0] ?? null));
  if (parent[0]) {
    const kids = await sql.unsafe("SELECT id, left(name,24) AS name, tenant_id, status, pin_hash IS NOT NULL AS has_pin, created_at::date AS created FROM learners WHERE parent_id = \$\$" + parent[0].id + "\$\$ ORDER BY created_at");
    console.log("== learners of parent:", kids.length);
    for (const r of kids) console.log("  " + r.id + "  " + r.name + "  status=" + r.status + " pin=" + r.has_pin + " tenant=" + (r.tenant_id === parent[0].tenant_id ? "SAME" : r.tenant_id) + " created=" + r.created);
  }
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
echo "== family-svc refusals around 14:58 =="
kubectl -n aivo-staging logs deploy/family-svc --since=4h --tail=20000 2>/dev/null | grep -iE "403|forbidden|not readable|denied" | tail -12
echo "== identity-svc pin-login refusals =="
kubectl -n aivo-staging logs deploy/identity-svc --since=4h --tail=20000 2>/dev/null | grep -iE "pin.login|pin_login" | grep -iE "401|fail|denied|invalid" | tail -8
