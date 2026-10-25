-- DOWN migration for journaled migration 0339_billing_refund_dispute_revocation
-- Reverses: drizzle/0339_billing_refund_dispute_revocation.sql
-- LOSSY for revocation/dispute bookkeeping: rows keep their canceled status
-- (stripe_status / status / lifecycle_status are untouched), but WHY they
-- were revoked and any open-dispute flag are dropped. Export
-- `SELECT id, canceled_reason, dispute_open, dispute_id FROM subscriptions
-- WHERE canceled_reason IS NOT NULL OR dispute_open` first if that history
-- must be kept.
DROP INDEX IF EXISTS "tutor_subs_grace_expiry_idx";
--> statement-breakpoint
ALTER TABLE "subscriptions" DROP COLUMN IF EXISTS "dispute_event_at";
--> statement-breakpoint
ALTER TABLE "subscriptions" DROP COLUMN IF EXISTS "dispute_id";
--> statement-breakpoint
ALTER TABLE "subscriptions" DROP COLUMN IF EXISTS "dispute_open";
--> statement-breakpoint
ALTER TABLE "subscriptions" DROP COLUMN IF EXISTS "canceled_reason";
