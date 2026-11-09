-- Household multi-learner billing (authoritative per-learner model).
--
-- Aivo does NOT sell a flat household/Family subscription. Every paid learner
-- has an individually attributable learner_subscriptions row; one billing
-- record never grants access to more than one learner. Households earn the
-- graduated additional-learner discount (Household Discount Policy V1,
-- policy version "household-graduated.v3": positions 1/2/3/4/5+ ->
-- 0/15/25/35/40% off) by PAID-LEARNER POSITION, ranked by original paid
-- activation time. The discount changes PRICE ONLY: entitlement resolution
-- never reads these tables.
--
-- History is append-only: rebalances EXPIRE household_discount_allocations
-- rows (set expires_at) and append replacements, so historical invoice
-- economics and the policy version used at purchase are never overwritten.

CREATE TABLE IF NOT EXISTS "household_billing_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_owner_id" uuid NOT NULL REFERENCES "users"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "billing_customer_id" varchar(255),
  "currency" varchar(3) DEFAULT 'USD' NOT NULL,
  -- active | suspended | closed | pending_verification
  "status" varchar(24) DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "household_billing_accounts_tenant_idx"
  ON "household_billing_accounts" ("tenant_id");
--> statement-breakpoint
-- One live household billing account per owner.
CREATE UNIQUE INDEX IF NOT EXISTS "household_billing_accounts_owner_active_unique"
  ON "household_billing_accounts" ("account_owner_id")
  WHERE "status" in ('active','pending_verification','suspended');
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "household_billing_account_id" uuid NOT NULL REFERENCES "household_billing_accounts"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "plan_id" varchar(20) NOT NULL,
  "plan_version" varchar(40) NOT NULL,
  -- stripe | apple | google
  "provider" varchar(20) DEFAULT 'stripe' NOT NULL,
  "provider_subscription_id" varchar(255),
  "provider_subscription_item_id" varchar(255),
  -- monthly | annual
  "billing_interval" varchar(10) DEFAULT 'monthly' NOT NULL,
  "list_amount_cents" integer NOT NULL,
  "net_amount_cents" integer NOT NULL,
  -- pending_provider | trialing | active | past_due | canceled | expired
  -- | refunded | chargeback | sponsored_transition
  "status" varchar(24) DEFAULT 'pending_provider' NOT NULL,
  -- consumer | free | enterprise | district | school | pilot | scholarship | ngo
  "funding_source" varchar(16) DEFAULT 'consumer' NOT NULL,
  -- Original paid activation time: the immutable position-ranking key.
  "paid_activated_at" timestamp with time zone,
  -- Newest provider event applied (out-of-order delivery clock). Written
  -- ONLY by provider reconciliation, never by local wall-clock writes.
  "last_provider_event_at" timestamp with time zone,
  "current_period_start" timestamp with time zone,
  "current_period_end" timestamp with time zone,
  "cancel_at_period_end" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_subscriptions_household_idx"
  ON "learner_subscriptions" ("household_billing_account_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_subscriptions_learner_idx"
  ON "learner_subscriptions" ("learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_subscriptions_provider_sub_idx"
  ON "learner_subscriptions" ("provider_subscription_id");
--> statement-breakpoint
-- At most ONE live subscription per learner (duplicate purchase guard).
CREATE UNIQUE INDEX IF NOT EXISTS "learner_subscriptions_learner_live_unique"
  ON "learner_subscriptions" ("learner_id")
  WHERE "status" in ('pending_provider','trialing','active','past_due');
--> statement-breakpoint
-- One live provider subscription item maps to exactly ONE learner.
CREATE UNIQUE INDEX IF NOT EXISTS "learner_subscriptions_item_live_unique"
  ON "learner_subscriptions" ("provider_subscription_item_id")
  WHERE "status" in ('pending_provider','trialing','active','past_due')
    AND "provider_subscription_item_id" is not null;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "household_discount_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "version" varchar(64) NOT NULL,
  "effective_at" timestamp with time zone NOT NULL,
  "expires_at" timestamp with time zone,
  -- draft | active | retired
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "household_discount_policies_version_unique"
  ON "household_discount_policies" ("version");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "household_discount_tiers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "policy_id" uuid NOT NULL REFERENCES "household_discount_policies"("id"),
  "paid_learner_position_from" integer NOT NULL,
  -- NULL = open-ended tier (position N and above)
  "paid_learner_position_to" integer,
  "percentage_off" integer NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "household_discount_tiers_policy_idx"
  ON "household_discount_tiers" ("policy_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "household_discount_tiers_policy_from_unique"
  ON "household_discount_tiers" ("policy_id", "paid_learner_position_from");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "household_discount_allocations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "household_id" uuid NOT NULL REFERENCES "household_billing_accounts"("id"),
  "learner_subscription_id" uuid NOT NULL REFERENCES "learner_subscriptions"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "policy_version" varchar(64) NOT NULL,
  "paid_learner_position" integer NOT NULL,
  "list_amount_cents" integer NOT NULL,
  "discount_percent" integer NOT NULL,
  "discount_amount_cents" integer NOT NULL,
  "net_amount_cents" integer NOT NULL,
  "effective_at" timestamp with time zone DEFAULT now() NOT NULL,
  -- NULL while current; set (never rewritten) when a rebalance supersedes it.
  "expires_at" timestamp with time zone,
  -- checkout | activation | cancel | expire | plan_change | interval_change |
  -- sponsorship_start | sponsorship_end | refund | chargeback |
  -- household_merge | household_split | migration | manual
  "reason" varchar(32) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "household_discount_allocations_household_idx"
  ON "household_discount_allocations" ("household_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "household_discount_allocations_learner_idx"
  ON "household_discount_allocations" ("learner_id");
--> statement-breakpoint
-- One CURRENT allocation per learner subscription.
CREATE UNIQUE INDEX IF NOT EXISTS "household_discount_allocations_current_unique"
  ON "household_discount_allocations" ("learner_subscription_id")
  WHERE "expires_at" is null;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "billing_price_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "checkout_attempt_id" varchar(64) NOT NULL,
  "household_id" uuid NOT NULL REFERENCES "household_billing_accounts"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "plan_id" varchar(20) NOT NULL,
  "billing_interval" varchar(10) NOT NULL,
  "currency" varchar(3) DEFAULT 'USD' NOT NULL,
  "list_amount_cents" integer NOT NULL,
  "paid_learner_position" integer NOT NULL,
  "discount_percent" integer NOT NULL,
  "discount_amount_cents" integer NOT NULL,
  "net_amount_cents" integer NOT NULL,
  "household_total_before_cents" integer NOT NULL,
  "household_total_after_cents" integer NOT NULL,
  "policy_version" varchar(64) NOT NULL,
  -- HMAC-SHA256 (hex) over the priced fields.
  "signature" varchar(128) NOT NULL,
  -- issued | consumed | expired
  "status" varchar(16) DEFAULT 'issued' NOT NULL,
  "consumed_at" timestamp with time zone,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_price_snapshots_household_idx"
  ON "billing_price_snapshots" ("household_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_price_snapshots_learner_idx"
  ON "billing_price_snapshots" ("learner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "billing_price_snapshots_attempt_unique"
  ON "billing_price_snapshots" ("checkout_attempt_id");
