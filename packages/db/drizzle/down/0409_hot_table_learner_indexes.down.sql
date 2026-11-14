-- ============================================================================
-- DOWN migration for journaled migration 0409_hot_table_learner_indexes
-- Reverses: drizzle/0409_hot_table_learner_indexes.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Rollback analysis (reviewed): 0409 adds indexes only, so the down is pure
-- DROP INDEX IF EXISTS and cannot lose data. Dropping them only restores the
-- pre-0409 plans (seq scans on the hot session/audit reads: slow, not
-- incorrect). DROP INDEX takes ACCESS EXCLUSIVE on the table for an instant
-- (no scan). Indexes pre-created CONCURRENTLY out of band
-- (docs/devops/runbook-hot-indexes.md) carry the same names and are dropped
-- the same way.
-- ============================================================================

DROP INDEX IF EXISTS "audit_events_tenant_created_idx";

DROP INDEX IF EXISTS "audit_events_on_behalf_of_id_idx";

DROP INDEX IF EXISTS "audit_events_user_id_idx";

DROP INDEX IF EXISTS "lesson_sessions_learner_started_idx";

DROP INDEX IF EXISTS "tutor_sessions_learner_started_idx";
