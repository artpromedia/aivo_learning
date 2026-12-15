-- ============================================================================
-- DOWN migration for journaled migration 0520_integration_disconnect_receipts
-- Reverses: drizzle/0520_integration_disconnect_receipts.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops integration_disconnect_receipts, the record a district is given
-- when it disconnects a provider: who disconnected, whether the provider's
-- token was revoked, and when the imported data is due to be purged.
-- migrate-down exports the rows first (destructive-exports.json). The receipt
-- is the only schedule of a pending purge, so after this rollback no purge is
-- due; restore the receipts from the export before the purge job runs again.
-- ============================================================================

DROP INDEX IF EXISTS "idx_integration_disconnect_receipts_due";
DROP INDEX IF EXISTS "idx_integration_disconnect_receipts_tenant_conn";
DROP TABLE IF EXISTS "integration_disconnect_receipts";
