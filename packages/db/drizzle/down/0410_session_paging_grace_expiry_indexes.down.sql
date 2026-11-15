-- ============================================================================
-- DOWN migration for journaled migration 0410_session_paging_grace_expiry_indexes
-- Reverses: drizzle/0410_session_paging_grace_expiry_indexes.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Rollback analysis (reviewed): 0410 adds indexes only, so the down is pure
-- DROP INDEX IF EXISTS and cannot lose data. Dropping them only restores the
-- pre-0410 plans (a sort over the learner's sessions on the family sessions
-- page; a scan of tutor_subscriptions in the daily grace-expiry job: slow,
-- not incorrect). DROP INDEX takes ACCESS EXCLUSIVE on the table for an
-- instant (no scan). An index pre-created CONCURRENTLY out of band
-- (docs/devops/runbook-hot-indexes.md) carries the same name and is dropped
-- the same way.
-- ============================================================================

DROP INDEX IF EXISTS "tutor_subs_grace_expiry_idx";

DROP INDEX IF EXISTS "lesson_sessions_learner_started_ms_id_idx";
