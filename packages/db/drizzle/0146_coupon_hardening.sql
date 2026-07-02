-- =============================================================================
-- Coupon-engine hardening (pilot/promotion access pack).
--
--  1. `billing_coupons` gains binding + windowing + per-user-limit + campaign
--     columns. All nullable, so every existing coupon keeps its exact current
--     behavior:
--       assigned_email            — email-bound codes: only that account may
--                                   redeem (matched case-insensitively against
--                                   the redeemer's JWT email)
--       max_redemptions_per_user  — per-user cap, enforced against the durable
--                                   redemption ledger inside the redeem
--                                   transaction
--       starts_at                 — not-active-yet window (validate/redeem
--                                   reject with reason `not_active_yet`)
--       campaign                  — free-form campaign grouping for bulk
--                                   generation + analytics
--
--  2. `billing_coupon_redemptions` — durable per-redemption ledger (both
--     succeeded AND failed attempts). Powers per-user caps, idempotent
--     re-redeems, the admin redemption-history endpoint, failed-redemption /
--     abuse visibility, and campaign analytics. The pre-existing global
--     `redemptions` counter on `billing_coupons` stays authoritative for the
--     exhaustion check (now claimed atomically — see coupons.ts).
--
-- Idempotent throughout (ADD COLUMN IF NOT EXISTS / CREATE TABLE IF NOT
-- EXISTS) so dev DBs converge in place and re-runs are safe.
-- =============================================================================
ALTER TABLE "billing_coupons" ADD COLUMN IF NOT EXISTS "assigned_email" varchar(255);--> statement-breakpoint
ALTER TABLE "billing_coupons" ADD COLUMN IF NOT EXISTS "max_redemptions_per_user" integer;--> statement-breakpoint
ALTER TABLE "billing_coupons" ADD COLUMN IF NOT EXISTS "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_coupons" ADD COLUMN IF NOT EXISTS "campaign" varchar(100);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "billing_coupon_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"campaign" varchar(100),
	"coupon_type" varchar(20) NOT NULL,
	"user_id" uuid,
	"email" varchar(255),
	"tenant_id" uuid,
	"status" varchar(20) DEFAULT 'succeeded' NOT NULL,
	"failure_reason" varchar(64),
	"details" jsonb,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_coupon_redemptions_code_idx" ON "billing_coupon_redemptions" USING btree ("code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_coupon_redemptions_user_idx" ON "billing_coupon_redemptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_coupon_redemptions_time_idx" ON "billing_coupon_redemptions" USING btree ("redeemed_at");
