#!/usr/bin/env bash
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
const EMAIL = "iamdrofem@gmail.com";
const UID = "3977dafd-8150-476e-97ce-32c02bbaedb2";
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const links = await sql`select provider, external_id, status, migration_source from identity_links where user_id = ${UID}`;
  for (const l of links) console.log(`LINK: provider=${l.provider} external=${l.external_id} status=${l.status} source=${l.migration_source ?? "-"}`);
  if (!links.length) console.log("LINK: none (unlinked)");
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
