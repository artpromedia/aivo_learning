-- 0337_discount_redemption_lifecycle.sql
--
-- Red-team audit 2026-10-23, RT-01: an internal DISCOUNT coupon redemption
-- used to consume a redemption slot and answer "Discount applied" without
-- ever changing the charged price. The discount lifecycle is now explicit:
--
--   reserved          → the code was redeemed/evaluated for a buyer; one
--                       redemption slot is claimed and held under a TTL
--   checkout_created  → a provider checkout session carries the discount
--                       (a real Stripe coupon on the session, never
--                       metadata); the hold extends to the session lifetime
--   consumed          → the provider confirmed payment with the discount in
--                       the authoritative total (webhook); the durable
--                       redemption-ledger "succeeded" row is written HERE
--   released/expired  → abandoned or expired checkout returned the slot to
--                       the campaign budget
--
-- `billing_coupons.redemptions` remains the authoritative exhaustion
-- counter: a reservation claims it atomically and a release decrements it.
CREATE TABLE IF NOT EXISTS "billing_discount_reservations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(64) NOT NULL,
  "user_id" uuid,
  "tenant_id" uuid,
  "learner_id" uuid,
  "status" varchar(24) DEFAULT 'reserved' NOT NULL,
  "discount_pct" integer NOT NULL,
  "checkout_session_id" varchar(255),
  "stripe_coupon_id" varchar(255),
  "amount_discount_cents" integer,
  "currency" varchar(8),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "consumed_at" timestamp with time zone,
  "released_at" timestamp with time zone,
  "details" jsonb
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_discount_reservations_code_idx" ON "billing_discount_reservations" USING btree ("code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_discount_reservations_user_idx" ON "billing_discount_reservations" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_discount_reservations_sweep_idx" ON "billing_discount_reservations" USING btree ("status","expires_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "billing_discount_reservations_session_uq" ON "billing_discount_reservations" USING btree ("checkout_session_id") WHERE "checkout_session_id" IS NOT NULL;
