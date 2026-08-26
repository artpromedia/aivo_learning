#!/usr/bin/env bash
# Locate the AIVO account + Clerk user for the review case (read-only).
set -uo pipefail
NS=aivo-prod
POD="$(kubectl -n "$NS" get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')"
kubectl -n "$NS" exec "$POD" -- node -e '
const EMAIL = "iamdrofem@gmail.com";
(async () => {
  const postgres = require("postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const users = await sql`select id, role, email, created_at::date as created from users where lower(email) = ${EMAIL} limit 5`;
  for (const u of users) console.log(`AIVO: ${u.id} role=${u.role} created=${u.created.toISOString().slice(0,10)}`);
  if (!users.length) console.log("AIVO: no user with that email");
  const links = users.length ? await sql`select user_id, clerk_user_id, migration_source from identity_links where user_id = ${users[0].id}` : [];
  for (const l of links) console.log(`LINK: ${l.clerk_user_id} source=${l.migration_source}`);
  if (users.length && !links.length) console.log("LINK: none (unlinked)");
  await sql.end();
  const res = await fetch("https://api.clerk.com/v1/users?email_address=" + encodeURIComponent(EMAIL), {
    headers: { authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "user-agent": "aivo-ops-adoption-lookup/1.0" },
  });
  if (!res.ok) { console.log("CLERK: lookup HTTP " + res.status); return; }
  const arr = await res.json();
  for (const cu of arr) console.log(`CLERK: ${cu.id} created=${new Date(cu.created_at).toISOString().slice(0,10)} external=${cu.external_id ?? "-"}`);
  if (!arr.length) console.log("CLERK: no user with that email");
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
