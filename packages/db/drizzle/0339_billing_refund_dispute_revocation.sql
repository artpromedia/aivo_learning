-- 0339_billing_refund_dispute_revocation.sql
--
-- Launch red-team 2026-10-27, B15 (G-033): a refunded or lost-dispute plan
-- charge kept the subscription active, and support had no way to revoke a
-- subscription without database access. Revocation is now explicit on the
-- subscription row:
--
--   canceled_reason   why the plan was ended by AIVO rather than by the
--                     provider's own lifecycle: refunded | dispute_lost |
--                     fraud | support. NULL for every ordinary cancellation.
--                     A non-null value is also the idempotency latch: a
--                     replayed refund/dispute or a second operator revoke
--                     never applies twice.
--   dispute_open      a chargeback is open against one of the plan's
--                     charges. Informational: access is unchanged until the
--                     dispute closes (lost revokes, won clears the flag).
--   dispute_id        the provider dispute the flag belongs to.
--   dispute_event_at  provider event time of the last dispute event applied,
--                     so a redelivered `created` can never re-open a dispute
--                     that already closed.
--
-- Additive only; status vocabularies are varchar columns, so the new
-- `unmapped` plan value and the tutor add-on `expired` status need no DDL.
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "canceled_reason" varchar(32);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "dispute_open" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "dispute_id" varchar(255);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "dispute_event_at" timestamp;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_subs_grace_expiry_idx" ON "tutor_subscriptions" ("grace_ends_at") WHERE "status" = 'grace_period';
