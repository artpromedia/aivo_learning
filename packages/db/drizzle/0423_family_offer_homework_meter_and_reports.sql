-- Additive migration for the 2026-11-20.1 family offer:
--   1. plan_version on billing_price_snapshots (offer-version binding on signed quotes)
--   2. learner_homework_usage / homework_usage_intervals / homework_usage_leases
--      (single canonical active-time Homework Helper meter across web & mobile)
--   3. family_iep_report_bundles (automated parent IEP progress report + recommendations,
--      strictly separate from official school IDEA sped_progress_reports)

ALTER TABLE "billing_price_snapshots"
  ADD COLUMN IF NOT EXISTS "plan_version" varchar(40);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_homework_usage" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "period_key" varchar(32) NOT NULL,
  "period_start" timestamptz NOT NULL,
  "period_end" timestamptz NOT NULL,
  "plan_id" varchar(20) NOT NULL,
  "plan_version" varchar(40) NOT NULL,
  "committed_seconds" integer DEFAULT 0 NOT NULL,
  "reserved_seconds" integer DEFAULT 0 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_homework_usage_learner_period_unique"
  ON "learner_homework_usage" ("learner_id", "period_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_homework_usage_tenant_idx"
  ON "learner_homework_usage" ("tenant_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homework_usage_intervals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "canonical_session_id" varchar(128) NOT NULL,
  "period_key" varchar(32) NOT NULL,
  "device_id" varchar(128),
  "idempotency_key" varchar(160) NOT NULL,
  "interval_start" timestamptz NOT NULL,
  "interval_end" timestamptz NOT NULL,
  "engaged_seconds" integer DEFAULT 0 NOT NULL,
  "charged_seconds" integer DEFAULT 0 NOT NULL,
  "source_surface" varchar(32),
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "homework_usage_intervals_idem_unique"
  ON "homework_usage_intervals" ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_usage_intervals_learner_period_idx"
  ON "homework_usage_intervals" ("learner_id", "period_key", "interval_start");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homework_usage_leases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "canonical_session_id" varchar(128) NOT NULL,
  "period_key" varchar(32) NOT NULL,
  "device_id" varchar(128),
  "reserved_seconds" integer DEFAULT 0 NOT NULL,
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "last_heartbeat_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_usage_leases_learner_period_status_idx"
  ON "homework_usage_leases" ("learner_id", "period_key", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_usage_leases_expiry_idx"
  ON "homework_usage_leases" ("expires_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "homework_usage_leases_session_active_unique"
  ON "homework_usage_leases" ("canonical_session_id")
  WHERE "status" = 'active';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "family_iep_report_bundles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "plan_id" varchar(20) NOT NULL,
  "plan_version" varchar(40) NOT NULL,
  "cadence" varchar(16) NOT NULL,
  "period_key" varchar(32) NOT NULL,
  "period_start" timestamptz NOT NULL,
  "period_end" timestamptz NOT NULL,
  "time_zone" varchar(64) DEFAULT 'UTC' NOT NULL,
  "status" varchar(32) DEFAULT 'scheduled' NOT NULL,
  "evidence_count" integer DEFAULT 0 NOT NULL,
  "independent_count" integer DEFAULT 0 NOT NULL,
  "hint_assisted_count" integer DEFAULT 0 NOT NULL,
  "goal_linkage" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source_evidence_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "summary_text" text,
  "recommendation_text" text,
  "missing_evidence_note" text,
  "supplements_official_iep" boolean DEFAULT true NOT NULL,
  "generated_at" timestamptz,
  "notified_at" timestamptz,
  "read_at" timestamptz,
  "read_by_user_id" uuid REFERENCES "users"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "family_iep_report_bundles_logical_key_unique"
  ON "family_iep_report_bundles" ("learner_id", "plan_version", "cadence", "period_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "family_iep_report_bundles_tenant_learner_idx"
  ON "family_iep_report_bundles" ("tenant_id", "learner_id", "period_end");
