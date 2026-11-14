-- ============================================================================
-- DOWN migration for journaled migration 0406_pacing_application_receipts
-- Reverses: drizzle/0406_pacing_application_receipts.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- drops the pacing application receipts. Every row is exported first
-- (destructive-exports.json). Pacing plans, the curriculum event log and the
-- publication records are untouched: pre-0406 code applies events and
-- refreshes pacing exactly as before, it just keeps no durable record of
-- whether the fan-out finished (the nightly repair remains the backstop).
-- An unfinished fan-out recorded only in a dropped receipt is NOT resumed by
-- pre-0406 code on replay; the nightly repair converges it.
-- ============================================================================

DROP INDEX IF EXISTS "pacing_application_receipts_open_idx";
DROP INDEX IF EXISTS "pacing_application_receipts_assignment_idx";
DROP INDEX IF EXISTS "pacing_application_receipts_version_idx";
DROP TABLE IF EXISTS "pacing_application_receipts";
