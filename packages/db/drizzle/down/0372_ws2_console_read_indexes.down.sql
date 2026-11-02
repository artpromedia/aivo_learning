-- ============================================================================
-- DOWN migration for journaled migration 0372_ws2_console_read_indexes
-- Reverses: drizzle/0372_ws2_console_read_indexes.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: three plain (non-unique) indexes, no data. Dropping them
-- loses only the access paths; the console reads fall back to scans exactly as
-- before this migration. Nothing to export.
DROP INDEX IF EXISTS "idx_ai_usage_created_id";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_audit_log_tenant_seq";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_operation_receipts_audit_ref";
