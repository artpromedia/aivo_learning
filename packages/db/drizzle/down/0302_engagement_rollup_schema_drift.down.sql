-- ============================================================================
-- DOWN migration for journaled migration 0302_engagement_rollup_schema_drift
-- Reverses: drizzle/0302_engagement_rollup_schema_drift.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: milestone_id is an out-of-band column absent from the
-- repository schema and migrations. Re-adding NOT NULL is intentionally
-- unsafe because rows written after 0302 may contain NULL; the forward change
-- is therefore an intentional no-op on rollback. The column and any default
-- are preserved, and no destructive-exports entry is required.
SELECT 1;
