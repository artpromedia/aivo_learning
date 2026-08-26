#!/usr/bin/env bash
# Transactional dry-run of migration 0230 against the REAL staging database.
# Everything rolls back — proof the SQL converts cleanly, zero persistent change.
set -uo pipefail
kubectl -n aivo-staging exec -i deploy/identity-svc -- node - <<'JS'
(async () => {
  const postgres = require("/app/node_modules/.pnpm/postgres@3.4.9/node_modules/postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 1 });
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe(`
        DO $do$
        BEGIN
          IF EXISTS (
            SELECT 1
            FROM pg_attribute a
            JOIN pg_type t ON t.oid = a.atttypid
            WHERE a.attrelid = 'tenants'::regclass
              AND a.attname = 'status'
              AND NOT a.attisdropped
              AND t.typname = 'tenant_status'
          ) THEN
            ALTER TABLE "tenants" ALTER COLUMN "status" DROP DEFAULT;
            ALTER TABLE "tenants" ALTER COLUMN "status" TYPE varchar(20) USING lower("status"::text);
            ALTER TABLE "tenants" ALTER COLUMN "status" SET DEFAULT 'active';
          END IF;
        END $do$;`);
      await tx.unsafe(`UPDATE "tenants" SET "status" = lower("status") WHERE "status" IS NOT NULL AND "status" <> lower("status")`);
      await tx.unsafe(`DROP TYPE IF EXISTS "tenant_status"`);
      const col = await tx.unsafe(`select data_type, character_maximum_length, column_default from information_schema.columns where table_name = 'tenants' and column_name = 'status'`);
      console.log("post-forward column:", JSON.stringify(col[0]));
      const dist = await tx.unsafe(`select status, count(*)::int as n from tenants group by status order by n desc`);
      for (const d of dist) console.log("post-forward value:", d.status, "x", d.n);
      const typ = await tx.unsafe(`select count(*)::int as n from pg_type where typname = 'tenant_status'`);
      console.log("tenant_status type remaining:", typ[0].n);
      // Prove the previously-500ing write now succeeds:
      await tx.unsafe(`update tenants set status = 'suspended' where id = (select id from tenants limit 1)`);
      console.log("suspend write: OK");
      throw new Error("ROLLBACK_ON_PURPOSE");
    });
  } catch (e) {
    if (!String(e && e.message).includes("ROLLBACK_ON_PURPOSE")) throw e;
    console.log("transaction rolled back as planned");
  }
  const after = await sql.unsafe(`select data_type from information_schema.columns where table_name = 'tenants' and column_name = 'status'`);
  console.log("post-rollback column type (must be USER-DEFINED):", after[0].data_type);
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
