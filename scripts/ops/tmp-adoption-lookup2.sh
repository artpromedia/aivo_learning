#!/usr/bin/env bash
# Lookup take 2: resolve the postgres driver through the pod's pnpm store.
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
const EMAIL = "iamdrofem@gmail.com";
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const users = await sql`select id, role, created_at::date as created from users where lower(email) = ${EMAIL} limit 5`;
  for (const u of users) console.log(`AIVO: ${u.id} role=${u.role} created=${u.created.toISOString().slice(0,10)}`);
  if (!users.length) console.log("AIVO: no user with that email");
  if (users.length) {
    const links = await sql`select clerk_user_id, migration_source from identity_links where user_id = ${users[0].id}`;
    for (const l of links) console.log(`LINK: ${l.clerk_user_id} source=${l.migration_source}`);
    if (!links.length) console.log("LINK: none (unlinked)");
  }
  await sql.end();
  const res = await fetch("https://api.clerk.com/v1/users?email_address=" + encodeURIComponent(EMAIL), {
    headers: { authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "user-agent": "aivo-ops-adoption-lookup/1.0" },
  });
  if (!res.ok) { console.log("CLERK: lookup HTTP " + res.status); return; }
  const arr = await res.json();
  for (const cu of arr) console.log(`CLERK: ${cu.id} created=${new Date(cu.created_at).toISOString().slice(0,10)}`);
  if (!arr.length) console.log("CLERK: no user with that email");
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
