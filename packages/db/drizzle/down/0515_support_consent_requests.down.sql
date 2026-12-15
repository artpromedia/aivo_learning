-- ============================================================================
-- DOWN migration for journaled migration 0515_support_consent_requests
-- Reverses: drizzle/0515_support_consent_requests.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops support_consent_requests, the record of each request to see a
-- customer's account for a support case and of the customer's answer.
-- migrate-down exports the rows first (destructive-exports.json). With the
-- table gone no consent can be shown for a support view, so admin-svc's
-- support-view routes must be rolled back with it; they must not be left
-- running against a database without this table.
-- ============================================================================

DROP INDEX IF EXISTS "idx_support_consent_requests_subject";
DROP INDEX IF EXISTS "idx_support_consent_requests_case";
DROP TABLE IF EXISTS "support_consent_requests";
