-- ============================================================================
-- DOWN migration for journaled migration 0269_role_task_requests
-- Reverses: drizzle/0269_role_task_requests.sql
-- Hand-written and reviewed (R19). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope: DROPS role_task_requests.
--
-- DATA LOSS ON ROLLBACK — read before running in production:
-- every recorded observation/IEP-input request (including completed history)
-- is deleted, and the caregiver/therapist feeds fall back to reporting these
-- kinds as no-producer.
-- ============================================================================

DROP TABLE IF EXISTS "role_task_requests";
