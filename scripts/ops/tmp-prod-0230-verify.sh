#!/usr/bin/env bash
# Confirm 0230 landed in PROD: tenants.status must be varchar(20), enum gone.
set -uo pipefail
kubectl -n aivo-prod exec -i deploy/identity-svc -- node - <<'JS'
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const col = await sql`select data_type, character_maximum_length, column_default from information_schema.columns where table_name = ${"tenants"} and column_name = ${"status"}`;
  console.log("prod tenants.status:", JSON.stringify(col[0]));
  const typ = await sql`select count(*)::int as n from pg_type where typname = ${"tenant_status"}`;
  console.log("tenant_status enum remaining:", typ[0].n);
  const dist = await sql`select status, count(*)::int as n from tenants group by status order by n desc`;
  for (const d of dist) console.log("value:", d.status, "x", d.n);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
