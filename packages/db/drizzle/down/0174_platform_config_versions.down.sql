-- ============================================================================
-- DOWN migration for journaled migration 0174_platform_config_versions
-- Reverses: drizzle/0174_platform_config_versions.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP TABLE IF EXISTS "platform_config_versions";
