#!/usr/bin/env bash
# List fixture/test accounts in the STAGING identity DB (emails + roles only).
set -uo pipefail
POD="$(kubectl -n aivo-staging get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')"
kubectl -n aivo-staging exec "$POD" -- node -e '
const { Client } = require("pg");
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const q = await c.query(`
    select u.email, u.role, u.created_at::date as created,
           (u.clerk_user_id is not null) as clerk_linked
    from users u
    where u.email ~* $1(e2e|maestro|clerk_test|test@|fixture)$1
    order by u.role, u.email limit 40`.replace(/\$1/g, "\x27"));
  for (const r of q.rows) console.log(`${r.role.padEnd(12)} ${r.email}  clerk=${r.clerk_linked}  created=${r.created.toISOString().slice(0,10)}`);
  const l = await c.query(`
    select l.display_name, l.id, (lp.learner_id is not null) as has_pin
    from learners l
    left join learner_pins lp on lp.learner_id = l.id
    where l.display_name in (\x27Mia\x27,\x27Leo\x27,\x27Xenia\x27) limit 10`);
  console.log("--- learners ---");
  for (const r of l.rows) console.log(`${r.display_name.padEnd(8)} ${r.id}  pin=${r.has_pin}`);
  await c.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
