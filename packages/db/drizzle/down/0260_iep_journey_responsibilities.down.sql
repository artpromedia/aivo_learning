-- ============================================================================
-- DOWN migration for journaled migration 0260_iep_journey_responsibilities
-- Reverses: drizzle/0260_iep_journey_responsibilities.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================
-- Rollback disables the new implementation-loop columns/table without
-- touching any canonical legal-record row that predates 0260. The
-- responsibilities backfill (state = 'acknowledged') is reversed by the
-- column drop itself — acknowledged_at, the source of truth, is untouched.

DROP POLICY IF EXISTS "sped_implementation_blockers_tenant_isolation" ON "sped_implementation_blockers";

ALTER TABLE "sped_implementation_blockers" DISABLE ROW LEVEL SECURITY;

DROP INDEX IF EXISTS "sped_impl_blockers_idem_uq";

DROP INDEX IF EXISTS "sped_impl_blockers_case_manager_idx";

DROP INDEX IF EXISTS "sped_impl_blockers_responsibility_idx";

DROP INDEX IF EXISTS "sped_impl_blockers_tenant_state_idx";

DROP TABLE IF EXISTS "sped_implementation_blockers";

DROP INDEX IF EXISTS "sped_impl_responsibilities_idem_uq";

DROP INDEX IF EXISTS "sped_impl_responsibilities_person_state_idx";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "revision";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "idempotency_key";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "superseded_at";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "assigned_at";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "assigned_by";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "effective_end";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "effective_start";

ALTER TABLE "sped_implementation_responsibilities" DROP COLUMN IF EXISTS "state";

ALTER TABLE "sped_team_memberships" DROP COLUMN IF EXISTS "effective_at";
