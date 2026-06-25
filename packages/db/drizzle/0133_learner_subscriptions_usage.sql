-- Per-learner subscriptions, weekly usage metering, parent upgrade
-- requests, and enterprise contracts.
--
-- See packages/db/src/schema/learner-billing.ts and
-- docs/tutor-plan-entitlement-audit.md. Consumer subscriptions are
-- assigned per learner (Free / Pro / Premium can coexist in one family);
-- the parent stays the Stripe customer while each subscription item maps
-- to a learner. Canonical plan/subject/tutor ids come from
-- @aivo/billing-entitlements. All statements are idempotent.

CREATE TABLE IF NOT EXISTS "learner_plan_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "account_owner_id" uuid REFERENCES "users"("id"),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "plan_id" varchar(20) NOT NULL,
  "plan_version" varchar(40) NOT NULL,
  "subscription_id" uuid REFERENCES "subscriptions"("id"),
  "subscription_item_id" varchar(255),
  "status" varchar(24) NOT NULL DEFAULT 'active',
  "effective_at" timestamptz NOT NULL DEFAULT now(),
  "current_period_start" timestamptz,
  "current_period_end" timestamptz,
  "cancel_at_period_end" boolean NOT NULL DEFAULT false,
  "grace_ends_at" timestamptz,
  "sponsorship_type" varchar(16) NOT NULL DEFAULT 'consumer',
  "enterprise_contract_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "learner_plan_assignments_learner_idx" ON "learner_plan_assignments" ("learner_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_plan_assignments_tenant_idx" ON "learner_plan_assignments" ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_plan_assignments_learner_active_unique"
  ON "learner_plan_assignments" ("learner_id")
  WHERE "status" in ('active','trialing','grace','past_due');--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "learner_subject_selections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "subscription_item_id" varchar(255),
  "subject_id" varchar(40) NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "selected_by" uuid REFERENCES "users"("id"),
  "effective_at" timestamptz NOT NULL DEFAULT now(),
  "removed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "learner_subject_selections_learner_idx" ON "learner_subject_selections" ("learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_subject_selections_active_unique"
  ON "learner_subject_selections" ("learner_id", "subject_id")
  WHERE "status" = 'active';--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "learning_usage_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "subject_id" varchar(40),
  "tutor_key" varchar(20),
  "lesson_session_id" uuid,
  "usage_week" varchar(10) NOT NULL,
  "plan_id" varchar(20),
  "plan_version" varchar(40),
  "source_platform" varchar(20),
  "started_at" timestamptz NOT NULL DEFAULT now(),
  "last_heartbeat_at" timestamptz,
  "completed_at" timestamptz,
  "active_seconds" integer NOT NULL DEFAULT 0,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "idempotency_key" varchar(160),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "learning_usage_sessions_learner_week_idx" ON "learning_usage_sessions" ("learner_id", "usage_week");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learning_usage_sessions_idem_unique"
  ON "learning_usage_sessions" ("idempotency_key")
  WHERE "idempotency_key" is not null;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "learning_usage_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" uuid NOT NULL REFERENCES "learning_usage_sessions"("id"),
  "learner_id" uuid NOT NULL,
  "usage_week" varchar(10) NOT NULL,
  "kind" varchar(20) NOT NULL,
  "active_seconds_delta" integer NOT NULL DEFAULT 0,
  "occurred_at" timestamptz NOT NULL DEFAULT now(),
  "idempotency_key" varchar(160),
  "source_platform" varchar(20),
  "created_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "learning_usage_events_session_idx" ON "learning_usage_events" ("session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learning_usage_events_learner_week_idx" ON "learning_usage_events" ("learner_id", "usage_week");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learning_usage_events_idem_unique"
  ON "learning_usage_events" ("idempotency_key")
  WHERE "idempotency_key" is not null;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "learner_weekly_usage" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "usage_week" varchar(10) NOT NULL,
  "pooling_key" varchar(40) NOT NULL DEFAULT '__pooled__',
  "committed_seconds" integer NOT NULL DEFAULT 0,
  "reserved_seconds" integer NOT NULL DEFAULT 0,
  "plan_id" varchar(20),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "learner_weekly_usage_unique" ON "learner_weekly_usage" ("learner_id", "usage_week", "pooling_key");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "usage_reservations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "session_id" uuid,
  "usage_week" varchar(10) NOT NULL,
  "pooling_key" varchar(40) NOT NULL DEFAULT '__pooled__',
  "reserved_seconds" integer NOT NULL DEFAULT 0,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "expires_at" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "usage_reservations_learner_week_idx" ON "usage_reservations" ("learner_id", "usage_week", "status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "usage_reservations_expiry_idx" ON "usage_reservations" ("expires_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "usage_adjustments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "usage_week" varchar(10) NOT NULL,
  "pooling_key" varchar(40) NOT NULL DEFAULT '__pooled__',
  "seconds_delta" integer NOT NULL,
  "reason" varchar(64),
  "created_by" uuid REFERENCES "users"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "usage_adjustments_learner_week_idx" ON "usage_adjustments" ("learner_id", "usage_week");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "learner_upgrade_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "requested_by_user_id" uuid REFERENCES "users"("id"),
  "requested_subject_id" varchar(40),
  "requested_tutor_key" varchar(20),
  "current_plan_id" varchar(20),
  "recommended_plan_id" varchar(20),
  "reason" varchar(40) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "parent_user_id" uuid REFERENCES "users"("id"),
  "notification_status" varchar(20) NOT NULL DEFAULT 'pending',
  "email_sent_at" timestamptz,
  "acted_on_at" timestamptz,
  "expires_at" timestamptz,
  "dedupe_key" varchar(200),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "learner_upgrade_requests_learner_idx" ON "learner_upgrade_requests" ("learner_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_upgrade_requests_parent_idx" ON "learner_upgrade_requests" ("parent_user_id", "status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_upgrade_requests_dedupe_unique"
  ON "learner_upgrade_requests" ("dedupe_key")
  WHERE "status" = 'pending' AND "dedupe_key" is not null;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "enterprise_contracts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "organization_name" varchar(255),
  "contract_ref" varchar(120),
  "pricing_model" varchar(20) NOT NULL DEFAULT 'seat',
  "seat_limit" integer,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "grace_ends_at" timestamptz,
  "is_pilot" boolean NOT NULL DEFAULT false,
  "usage_policy" jsonb DEFAULT '{}'::jsonb,
  "district_id" uuid,
  "school_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "enterprise_contracts_tenant_idx" ON "enterprise_contracts" ("tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "enterprise_contracts_status_idx" ON "enterprise_contracts" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "enterprise_contract_entitlements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "contract_id" uuid NOT NULL REFERENCES "enterprise_contracts"("id"),
  "entitlement_type" varchar(16) NOT NULL,
  "subject_id" varchar(40),
  "tutor_key" varchar(20),
  "created_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "enterprise_contract_entitlements_contract_idx" ON "enterprise_contract_entitlements" ("contract_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "enterprise_seat_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "contract_id" uuid NOT NULL REFERENCES "enterprise_contracts"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "school_id" uuid,
  "assigned_by" uuid REFERENCES "users"("id"),
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "assigned_at" timestamptz NOT NULL DEFAULT now(),
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "enterprise_seat_assignments_learner_idx" ON "enterprise_seat_assignments" ("learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_seat_assignments_active_unique"
  ON "enterprise_seat_assignments" ("contract_id", "learner_id")
  WHERE "status" = 'active';--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "billing_outbox_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "aggregate_type" varchar(40) NOT NULL,
  "aggregate_id" varchar(64),
  "event_type" varchar(64) NOT NULL,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" varchar(16) NOT NULL DEFAULT 'pending',
  "attempts" integer NOT NULL DEFAULT 0,
  "available_at" timestamptz NOT NULL DEFAULT now(),
  "processed_at" timestamptz,
  "last_error" text,
  "idempotency_key" varchar(200),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "billing_outbox_events_pending_idx" ON "billing_outbox_events" ("status", "available_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "billing_outbox_events_idem_unique"
  ON "billing_outbox_events" ("idempotency_key")
  WHERE "idempotency_key" is not null;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "enterprise_sales_leads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization" varchar(255) NOT NULL,
  "contact_name" varchar(160),
  "role" varchar(80),
  "email" varchar(255) NOT NULL,
  "phone" varchar(40),
  "learner_count" integer,
  "school_count" integer,
  "district" varchar(160),
  "notes" text,
  "requested_package" varchar(80),
  "attribution" jsonb DEFAULT '{}'::jsonb,
  "status" varchar(20) NOT NULL DEFAULT 'new',
  "dedupe_key" varchar(255),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "enterprise_sales_leads_status_idx" ON "enterprise_sales_leads" ("status", "created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "enterprise_sales_leads_dedupe_unique"
  ON "enterprise_sales_leads" ("dedupe_key")
  WHERE "dedupe_key" is not null;
