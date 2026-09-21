-- Down migration for 0062_safety_notification_delivery.
-- Drops the recoverable-delivery bookkeeping added to safety_notifications.
-- Reversible and non-destructive to the core notification record (recipient,
-- subject, status, reason are untouched).
DROP INDEX IF EXISTS "safety_notification_dedupe_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "safety_notification_due_idx";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "acknowledged_at";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "delivered_at";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "dedupe_key";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "escalation_due_at";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "provider_message_id";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "last_error";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "next_attempt_at";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "attempts";
