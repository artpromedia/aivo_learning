#!/usr/bin/env bash
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const rows = await sql`select linked_at, created_at from identity_links where external_id = ${"user_3ICg9dhfZXfTu9lGK0zXl0LerbZ"}`;
  for (const r of rows) console.log(`linked_at=${r.linked_at?.toISOString?.() ?? r.linked_at} created_at=${r.created_at?.toISOString?.() ?? r.created_at}`);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
