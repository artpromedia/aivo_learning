-- ============================================================================
-- DOWN migration for journaled migration 0307_entry_check_sessions
-- Reverses: drizzle/0307_entry_check_sessions.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: drops the three entry-check tables wholesale — any
-- sessions, attempt rows and durable evidence written while 0307 was live
-- are destroyed. The migrate-down runner exports them to JSONL first
-- (destructive-exports.json), so the rollback is lossless by default.
DROP TABLE IF EXISTS "entry_check_evidence";
--> statement-breakpoint
DROP TABLE IF EXISTS "entry_check_attempts";
--> statement-breakpoint
DROP TABLE IF EXISTS "entry_check_sessions";
