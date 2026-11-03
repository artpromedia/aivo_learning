-- ============================================================================
-- DOWN migration for journaled migration 0372_ws2_job_run_requests
-- Reverses: drizzle/0372_ws2_job_run_requests.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the run-request lifecycle history. The rows are exported
-- first (drizzle/down/destructive-exports.json). The job.run_now audit rows in
-- admin_audit_log are untouched.
-- ============================================================================
DROP TABLE IF EXISTS "job_run_requests";
