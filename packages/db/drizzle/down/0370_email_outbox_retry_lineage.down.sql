-- ============================================================================
-- DOWN migration for journaled migration 0370_email_outbox_retry_lineage
-- Reverses: drizzle/0370_email_outbox_retry_lineage.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the retry lineage between superseded rows and their
-- replacement attempts (exported first via destructive-exports.json). The
-- rows themselves, their statuses and the audit history are untouched.
-- ============================================================================
DROP INDEX IF EXISTS "email_outbox_retry_of_idx";
--> statement-breakpoint
ALTER TABLE "email_outbox" DROP COLUMN IF EXISTS "retry_requested_by";
--> statement-breakpoint
ALTER TABLE "email_outbox" DROP COLUMN IF EXISTS "retry_operation_id";
--> statement-breakpoint
ALTER TABLE "email_outbox" DROP COLUMN IF EXISTS "retry_reference";
--> statement-breakpoint
ALTER TABLE "email_outbox" DROP COLUMN IF EXISTS "retry_reason";
--> statement-breakpoint
ALTER TABLE "email_outbox" DROP COLUMN IF EXISTS "superseded_by";
--> statement-breakpoint
ALTER TABLE "email_outbox" DROP COLUMN IF EXISTS "retry_of";
