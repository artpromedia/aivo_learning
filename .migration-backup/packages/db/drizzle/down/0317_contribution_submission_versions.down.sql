-- ============================================================================
-- DOWN migration for journaled migration 0317_contribution_submission_versions
-- Reverses: drizzle/0317_contribution_submission_versions.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP INDEX IF EXISTS "idx_csv_source";

DROP INDEX IF EXISTS "idx_csv_tenant_learner";

DROP INDEX IF EXISTS "uq_csv_source_version";

DROP TABLE IF EXISTS "contribution_submission_versions";
