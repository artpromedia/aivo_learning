-- Down migration for 0063_c10_event_recovery.
-- Drops the claim table, the outbox bookkeeping on event_log and the envelope
-- columns on event_dead_letters. The core dead-letter record (consumer,
-- event, payload, error, attempts, status) is untouched; rows marked
-- 'superseded_duplicate' by the up migration stay resolved (non-destructive).
DROP INDEX IF EXISTS "event_dead_letter_pending_uq";
--> statement-breakpoint
ALTER TABLE "event_dead_letters" DROP COLUMN IF EXISTS "resolution";
--> statement-breakpoint
ALTER TABLE "event_dead_letters" DROP COLUMN IF EXISTS "resolved_at";
--> statement-breakpoint
ALTER TABLE "event_dead_letters" DROP COLUMN IF EXISTS "envelope";
--> statement-breakpoint
ALTER TABLE "event_dead_letters" DROP COLUMN IF EXISTS "occurred_at";
--> statement-breakpoint
ALTER TABLE "event_dead_letters" DROP COLUMN IF EXISTS "source";
--> statement-breakpoint
ALTER TABLE "event_dead_letters" DROP COLUMN IF EXISTS "subject_id";
--> statement-breakpoint
DROP INDEX IF EXISTS "event_consumer_claim_tenant_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "event_consumer_claim_status_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "event_consumer_claim_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "event_consumer_claims";
--> statement-breakpoint
DROP INDEX IF EXISTS "event_log_transport_pending_idx";
--> statement-breakpoint
ALTER TABLE "event_log" DROP COLUMN IF EXISTS "last_publish_error";
--> statement-breakpoint
ALTER TABLE "event_log" DROP COLUMN IF EXISTS "publish_attempts";
--> statement-breakpoint
ALTER TABLE "event_log" DROP COLUMN IF EXISTS "published_at";
--> statement-breakpoint
ALTER TABLE "event_log" DROP COLUMN IF EXISTS "transport_status";
