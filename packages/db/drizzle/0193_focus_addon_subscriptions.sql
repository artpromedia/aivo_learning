-- AIVO Focus add-on billing domain (schema: packages/db/src/schema/focus-billing.ts;
-- docs/billing/focus-addon.md). Canonical per-learner add-on subscription rows all
-- three purchase rails (Stripe / Apple / Google) converge onto, an append-only
-- lifecycle event log (the billing-svc → web BFF publication seam), and the
-- EXPLICIT enterprise-contract add-on inclusion column. Add-ons are NOT plans:
-- nothing here touches `subscriptions` or `learner_plan_assignments`.
CREATE TABLE IF NOT EXISTS "focus_addon_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "account_owner_id" uuid,
  "add_on_id" varchar(20) NOT NULL,
  "provider" varchar(16) NOT NULL,
  "status" varchar(24) DEFAULT 'pending' NOT NULL,
  "external_customer_id" varchar(255),
  "stripe_subscription_id" varchar(255),
  "apple_original_transaction_id" varchar(64),
  "google_purchase_token" varchar(255),
  "product_id" varchar(255),
  "current_period_start" timestamp with time zone,
  "current_period_end" timestamp with time zone,
  "cancel_at_period_end" boolean DEFAULT false NOT NULL,
  "grace_expires_at" timestamp with time zone,
  "pending_purchase" boolean DEFAULT false NOT NULL,
  "linked_replacement_transaction_id" varchar(255),
  "catalog_version" varchar(40) NOT NULL,
  "canceled_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "ack_state" varchar(16),
  "ack_attempts" integer DEFAULT 0 NOT NULL,
  "last_ack_attempt_at" timestamp with time zone,
  "acknowledged_at" timestamp with time zone,
  "last_stripe_event_at" timestamp with time zone,
  "last_apple_signed_date" timestamp with time zone,
  "last_google_event_time" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "focus_addon_subscriptions" ADD CONSTRAINT "focus_addon_subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "focus_addon_subscriptions" ADD CONSTRAINT "focus_addon_subscriptions_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "focus_addon_subscriptions" ADD CONSTRAINT "focus_addon_subscriptions_account_owner_id_users_id_fk" FOREIGN KEY ("account_owner_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_addon_subs_tenant_idx" ON "focus_addon_subscriptions" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_addon_subs_learner_idx" ON "focus_addon_subscriptions" ("learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_addon_subs_ack_state_idx" ON "focus_addon_subscriptions" ("ack_state");
--> statement-breakpoint
-- THE cross-rail invariant: at most one LIVE row per (tenant, learner, add-on).
CREATE UNIQUE INDEX IF NOT EXISTS "focus_addon_subs_live_unique" ON "focus_addon_subscriptions" ("tenant_id","learner_id","add_on_id") WHERE "status" in ('pending','active','grace','billing_retry','on_hold','paused');
--> statement-breakpoint
-- Per-rail replay protection (NULLs don't participate, same as `subscriptions`).
CREATE UNIQUE INDEX IF NOT EXISTS "focus_addon_subs_stripe_sub_unique" ON "focus_addon_subscriptions" ("stripe_subscription_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_addon_subs_apple_orig_txn_unique" ON "focus_addon_subscriptions" ("apple_original_transaction_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "focus_addon_subs_google_token_unique" ON "focus_addon_subscriptions" ("google_purchase_token");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "focus_addon_events" (
  "seq" bigserial PRIMARY KEY NOT NULL,
  "subscription_id" uuid,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "add_on_id" varchar(20) NOT NULL,
  "event_type" varchar(48) NOT NULL,
  "provider" varchar(16),
  "status" varchar(24) NOT NULL,
  "granted" boolean NOT NULL,
  "occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb
);
--> statement-breakpoint
DO $$ BEGIN
 -- Short explicit name: the drizzle-conventional one exceeds Postgres's
 -- 63-char identifier limit and would be silently truncated.
 ALTER TABLE "focus_addon_events" ADD CONSTRAINT "focus_addon_events_subscription_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "focus_addon_subscriptions"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_addon_events_tenant_idx" ON "focus_addon_events" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "focus_addon_events_learner_idx" ON "focus_addon_events" ("learner_id");
--> statement-breakpoint
-- Explicit enterprise add-on inclusion: entitlement_type='addon' + add_on_id.
-- An add-on is NEVER inferred from plan=enterprise or from an 'all' content row.
ALTER TABLE "enterprise_contract_entitlements" ADD COLUMN IF NOT EXISTS "add_on_id" varchar(20);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_contract_entitlements_addon_unique" ON "enterprise_contract_entitlements" ("contract_id","add_on_id") WHERE "add_on_id" is not null;
