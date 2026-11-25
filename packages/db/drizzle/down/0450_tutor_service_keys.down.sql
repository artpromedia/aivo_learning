-- ============================================================================
-- DOWN migration for journaled migration 0450_tutor_service_keys
-- Reverses: drizzle/0450_tutor_service_keys.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Drops the tutor-svc service-key table. Its rows are random keys, not
-- learner or customer data, so nothing is exported: tutor-svc generates a
-- fresh key on its next start, and only kindergarten artifact read tokens
-- still inside their five minutes stop working.
-- ============================================================================

DROP TABLE IF EXISTS "tutor_service_keys";
