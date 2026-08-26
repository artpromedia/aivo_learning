#!/usr/bin/env bash
# READ-ONLY: what are the 4 apply-failed accounts (placeholder/test domains)?
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const ids = ["3052748b-98fd-423a-bf81-b43f2b408525","a9cab050-0e1e-4724-b569-ca20f2dcbc9b","7ff379bd-afb6-4915-83b8-1939db82e437","e09ece26-14d4-4be2-a624-94cfae9283bb","3f69d8d3-3c3b-4d7a-afa0-808eb4b9d2b0"];
  for (const id of ids) {
    const [u] = await sql.unsafe("SELECT id, split_part(email, \$\$@\$\$, 2) AS domain, role, provisioned_by, created_at::date AS created, password_hash IS NOT NULL AS has_pw, deactivated_at IS NOT NULL AS deactivated, last_login_at::date AS last_login FROM users WHERE id = \$\$" + id + "\$\$");
    if (!u) { console.log(id.slice(0,8) + ": NOT FOUND"); continue; }
    const [k] = await sql.unsafe("SELECT count(*)::int AS n FROM learners WHERE parent_id = \$\$" + id + "\$\$");
    const [lp] = await sql.unsafe("SELECT count(*)::int AS n FROM learners WHERE user_id = \$\$" + id + "\$\$");
    console.log(JSON.stringify({ id: u.id.slice(0,8), domain: u.domain, role: u.role, prov: u.provisioned_by, created: u.created, has_pw: u.has_pw, deact: u.deactivated, last_login: u.last_login, learners_as_parent: k.n, learner_rows_as_user: lp.n }));
  }
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
