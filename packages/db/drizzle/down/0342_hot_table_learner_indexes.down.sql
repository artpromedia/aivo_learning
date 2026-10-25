-- ============================================================================
-- DOWN migration for journaled migration 0342_hot_table_learner_indexes
-- Reverses: drizzle/0342_hot_table_learner_indexes.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Rollback analysis (reviewed): 0342 is purely additive indexes, so the down
-- path is pure DROP INDEX IF EXISTS and cannot lose data. Dropping them only
-- restores the pre-0342 plans (seq scans on the hot session/audit reads —
-- slow, not incorrect). If the indexes were pre-created CONCURRENTLY out of
-- band (docs/devops/runbook-hot-indexes-2026-10.md), this down drops those
-- same indexes by name.
-- ============================================================================

DROP INDEX IF EXISTS "audit_events_tenant_created_idx";

DROP INDEX IF EXISTS "audit_events_on_behalf_of_id_idx";

DROP INDEX IF EXISTS "audit_events_user_id_idx";

DROP INDEX IF EXISTS "lesson_sessions_tenant_learner_started_idx";

DROP INDEX IF EXISTS "tutor_sessions_tenant_learner_started_idx";
