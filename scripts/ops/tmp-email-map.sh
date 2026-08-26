#!/usr/bin/env bash
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const emails = ["ofemekapong@gmail.com", "ofemekapongofem@gmail.com", "iamdrofem@gmail.com"];
  for (const e of emails) {
    const rows = await sql`select id, role, created_at::date as created from users where lower(email) = ${e}`;
    for (const r of rows) console.log(`${e} -> AIVO ${r.id} role=${r.role} created=${r.created.toISOString().slice(0,10)}`);
    if (!rows.length) console.log(`${e} -> no AIVO account`);
  }
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
