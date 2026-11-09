-- ============================================================================
-- DOWN migration for journaled migration 0304_classrooms_tenant_id
-- Reverses: drizzle/0304_classrooms_tenant_id.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: drops the composite school/tenant foreign key, the
-- supporting schools (id, tenant_id) unique constraint, the tenant index and
-- classrooms.tenant_id. Every tenant_id value is derivable from the
-- classroom's school, and destructive-exports.json exports (id, school_id,
-- tenant_id) before the column is dropped. school_id stays NOT NULL, matching
-- 0002. On the legacy db1 shape tenant_id predated 0304; dropping it returns
-- that database to a shape the pre-0304 insert paths can write to.
ALTER TABLE "classrooms" DROP CONSTRAINT IF EXISTS "classrooms_school_tenant_fk";
ALTER TABLE "schools" DROP CONSTRAINT IF EXISTS "schools_id_tenant_id_unique";
DROP INDEX IF EXISTS "idx_classrooms_tenant";
ALTER TABLE "classrooms" DROP COLUMN IF EXISTS "tenant_id";
