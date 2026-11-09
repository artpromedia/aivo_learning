-- ============================================================================
-- DOWN migration for journaled migration 0303_engagement_rollup_schema_drift_status
-- Reverses: drizzle/0303_engagement_rollup_schema_drift_status.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: these are out-of-band columns absent from the repository
-- schema and migrations. Re-adding NOT NULL is intentionally unsafe because
-- rows written after 0303 may contain NULL; this rollback is therefore an
-- intentional no-op. Columns and defaults are preserved, and no destructive-
-- exports entry is required.
SELECT 1;
