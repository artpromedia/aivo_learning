#!/usr/bin/env bash
# What values does the legacy tenant_status enum hold, and which tables use it?
set -uo pipefail
kubectl -n aivo-staging exec deploy/identity-svc -- node -e '
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const vals = await sql`select enum_range(null::tenant_status) as v`;
  console.log("enum values:", vals[0].v);
  const uses = await sql`
    select a.attrelid::regclass::text as tbl, a.attname as col
    from pg_attribute a join pg_type t on t.oid = a.atttypid
    where t.typname = ${"tenant_status"} and a.attnum > 0 and not a.attisdropped`;
  for (const u of uses) console.log("used by:", u.tbl + "." + u.col);
  const dist = await sql`select status, count(*)::int as n from tenants group by status order by n desc`;
  for (const d of dist) console.log("tenants.status =", d.status, "x", d.n);
  const def = await sql`
    select column_default from information_schema.columns
    where table_name = ${"tenants"} and column_name = ${"status"}`;
  console.log("column default:", def[0]?.column_default);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
echo "=== same check in PROD (drift there too?) ==="
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  const c = await sql`select data_type, udt_name, column_default from information_schema.columns where table_name = ${"tenants"} and column_name = ${"status"}`;
  console.log("prod tenants.status:", JSON.stringify(c[0] ?? null));
  if (c[0]?.data_type === "USER-DEFINED") {
    const vals = await sql`select enum_range(null::tenant_status) as v`;
    console.log("prod enum values:", vals[0].v);
  }
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
'
