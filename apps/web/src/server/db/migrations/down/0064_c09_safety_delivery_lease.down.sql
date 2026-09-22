-- Down migration for 0064_c09_safety_delivery_lease.
-- Drops the lease/claim, version, idempotency-epoch and suppression
-- bookkeeping added to safety_notifications. Non-destructive to the core
-- notification record (recipient, subject, status, reason, provider message id
-- and the A09 delivery columns are untouched). A row left in status
-- 'claimed' or 'suppressed' keeps that status; the pre-C09 drainer treats
-- both as "not queued" and leaves them alone. Rolling 0064 forward again
-- re-adds lease_expires_at as NULL on such a 'claimed' row; the C09 drainer
-- treats a claimed row with a NULL deadline as an abandoned lease and takes
-- it over on the next pass (lookup first, then re-send under its key), so an
-- alert that was in flight at rollback time still leaves.
DROP INDEX IF EXISTS "safety_notification_lease_idx";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "authority_checked_at";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "suppressed_reason";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "suppressed_at";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "provider_idempotency_key";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "send_epoch";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "version";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "lease_expires_at";
--> statement-breakpoint
ALTER TABLE "safety_notifications" DROP COLUMN IF EXISTS "lease_owner";
