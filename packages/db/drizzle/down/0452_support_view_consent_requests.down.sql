-- ============================================================================
-- DOWN migration for journaled migration 0452_support_view_consent_requests
-- Reverses: drizzle/0452_support_view_consent_requests.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Drops the support view-session consent request table. Its rows are exported
-- first by destructive-exports.json. Consents GRANTED through a request are
-- ordinary consent_records rows and are kept: a granted consent stays valid
-- (and revocable) after this rollback; only the request history goes.
-- identity-svc must be rolled back with it (its consent-request routes read
-- and write this table).
-- ============================================================================

DROP INDEX IF EXISTS "idx_support_view_consent_requests_consenter";
DROP INDEX IF EXISTS "idx_support_view_consent_requests_case";
DROP INDEX IF EXISTS "uq_support_view_consent_requests_consent";
DROP INDEX IF EXISTS "uq_support_view_consent_requests_idempotency";
DROP TABLE IF EXISTS "support_view_consent_requests";
