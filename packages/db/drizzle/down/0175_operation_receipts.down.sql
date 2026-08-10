-- ============================================================================
-- DOWN migration for journaled migration 0175_operation_receipts
-- Reverses: drizzle/0175_operation_receipts.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP TABLE IF EXISTS "operation_receipts";
