-- 0379_price_campaign_console.sql
--
-- Round-2 S2: the price campaign console (platform-admin
-- /platform/coupons/campaigns, billing-svc /api/billing/admin/campaigns).
--
-- A price campaign is NOT a second pricing model. The priced object stays the
-- DISCOUNT row in `billing_coupons` that the household price preview, both
-- checkouts and the RT-01 reservation lifecycle already evaluate:
--   discount_pct, starts_at, expires_at, max_redemptions,
--   max_redemptions_per_user, active.
-- This table is the console's lifecycle record over that row, 1:1 by code:
--
--   draft      coupon row inactive; charges nobody
--   published  coupon row active (only after the payment provider
--              acknowledged the matching provider coupon)
--   revoked    coupon row inactive again; terminal
--
-- plus the eligibility the coupon row cannot express (plans, checkout
-- channels), the operator's wall-clock window and timezone, the provider
-- sync outcome, and the optimistic-concurrency version. Checkout and the
-- household quote read plan/channel eligibility from here for codes that
-- have a campaign row; codes without one behave exactly as before.
CREATE TABLE IF NOT EXISTS "billing_price_campaigns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(64) NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "lifecycle" varchar(16) DEFAULT 'draft' NOT NULL,
  "name" varchar(200) NOT NULL,
  "template_key" varchar(64),
  "offer_kind" varchar(16) DEFAULT 'percent_off' NOT NULL,
  "duration_kind" varchar(16) DEFAULT 'once' NOT NULL,
  "plan_ids" text[] NOT NULL,
  "channels" text[] NOT NULL,
  "window_timezone" varchar(64) NOT NULL,
  "window_starts_local" varchar(19) NOT NULL,
  "window_ends_local" varchar(19) NOT NULL,
  "provider" varchar(16) DEFAULT 'stripe' NOT NULL,
  "provider_sync_state" varchar(16) DEFAULT 'pending' NOT NULL,
  "provider_object_id" varchar(255),
  "provider_sync_error" text,
  "provider_sync_attempted_at" timestamp with time zone,
  "provider_synced_at" timestamp with time zone,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "published_by" varchar(128),
  "published_at" timestamp with time zone,
  "revoked_by" varchar(128),
  "revoked_at" timestamp with time zone,
  "revoke_reason" text,
  CONSTRAINT "billing_price_campaigns_code_fk"
    FOREIGN KEY ("code") REFERENCES "billing_coupons" ("code") ON DELETE RESTRICT,
  CONSTRAINT "billing_price_campaigns_lifecycle_check"
    CHECK ("lifecycle" IN ('draft', 'published', 'revoked')),
  -- Only what the reservation lifecycle and the provider coupon can carry
  -- today: a percentage, applied to the first charge.
  CONSTRAINT "billing_price_campaigns_offer_kind_check"
    CHECK ("offer_kind" IN ('percent_off')),
  CONSTRAINT "billing_price_campaigns_duration_kind_check"
    CHECK ("duration_kind" IN ('once')),
  CONSTRAINT "billing_price_campaigns_sync_state_check"
    CHECK ("provider_sync_state" IN ('pending', 'synced', 'failed', 'not_required')),
  CONSTRAINT "billing_price_campaigns_version_check" CHECK ("version" >= 1),
  CONSTRAINT "billing_price_campaigns_plans_nonempty" CHECK (cardinality("plan_ids") > 0),
  CONSTRAINT "billing_price_campaigns_channels_nonempty" CHECK (cardinality("channels") > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "billing_price_campaigns_code_uq"
  ON "billing_price_campaigns" USING btree ("code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_price_campaigns_list_idx"
  ON "billing_price_campaigns" USING btree ("created_at", "id");
