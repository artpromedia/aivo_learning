-- ============================================================================
-- DOWN migration for journaled migration 0291_c02_message_thread_learner_tenant
-- Reverses: drizzle/0291_c02_message_thread_learner_tenant.sql
-- Hand-written (C02 fix round 2); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one nullable column whose value is a copy of
-- learners.tenant_id taken at thread creation. Dropping it destroys nothing
-- that cannot be re-derived (re-applying 0291 re-copies it), so no
-- destructive-exports entry is needed. The pre-0291 service resolves the
-- policy in the thread's own tenant context, exactly as before.
ALTER TABLE "message_threads" DROP COLUMN IF EXISTS "learner_tenant_id";
