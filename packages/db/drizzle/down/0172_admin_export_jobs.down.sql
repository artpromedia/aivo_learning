-- ============================================================================
-- DOWN migration for journaled migration 0172_admin_export_jobs
-- Reverses: drizzle/0172_admin_export_jobs.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP TABLE IF EXISTS "export_jobs";
