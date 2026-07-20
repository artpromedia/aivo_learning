-- ============================================================================
-- DOWN migration for journaled migration 0168_support_ticket_lifecycle
-- Reverses: drizzle/0168_support_ticket_lifecycle.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP TABLE IF EXISTS "support_ticket_comments";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_support_tickets_priority";
--> statement-breakpoint
ALTER TABLE "support_tickets" DROP COLUMN IF EXISTS "resolution";
--> statement-breakpoint
ALTER TABLE "support_tickets" DROP COLUMN IF EXISTS "priority";
