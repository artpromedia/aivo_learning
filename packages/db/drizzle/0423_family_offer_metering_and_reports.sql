-- Versioned family offer (2026-11): two independent ledgers.
--
--   homework_helper_usage_*      Monthly Homework Helper allowance, metered
--                                separately from learner_weekly_usage.
--   parent_iep_report_*          One parent-facing IEP progress bundle per
--                                learner per reporting period, and one
--                                delivery claim per bundle, parent, channel.
--
-- Additive only: no existing table, column or row is changed. Nothing reads
-- these tables until a learner's plan resolves under an offer version that
-- meters Homework Helper or schedules parent reports.
CREATE TABLE IF NOT EXISTS "homework_helper_usage_periods" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "period_start" timestamptz NOT NULL,
  "period_end" timestamptz NOT NULL,
  "plan_id" varchar(20) NOT NULL,
  "plan_version" varchar(40) NOT NULL,
  "limit_seconds" integer,
  "committed_seconds" integer NOT NULL DEFAULT 0,
  "metered_through" timestamptz,
  "closed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "homework_helper_usage_periods_window" CHECK ("period_end" > "period_start"),
  CONSTRAINT "homework_helper_usage_periods_committed" CHECK ("committed_seconds" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "homework_helper_usage_periods_learner_start_uq"
  ON "homework_helper_usage_periods" ("learner_id", "period_start");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_helper_usage_periods_learner_end_idx"
  ON "homework_helper_usage_periods" ("learner_id", "period_end");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homework_helper_usage_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "period_id" uuid NOT NULL REFERENCES "homework_helper_usage_periods"("id"),
  "homework_session_id" varchar(64) NOT NULL,
  "surface" varchar(24) NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "started_at" timestamptz NOT NULL DEFAULT now(),
  "last_beat_at" timestamptz,
  "active_seconds" integer NOT NULL DEFAULT 0,
  "source_platform" varchar(20),
  "completed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "homework_helper_usage_sessions_status" CHECK ("status" IN ('active', 'paused', 'completed', 'exhausted', 'abandoned')),
  CONSTRAINT "homework_helper_usage_sessions_surface" CHECK ("surface" IN ('tutor_homework', 'companion_classwork'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "homework_helper_usage_sessions_homework_uq"
  ON "homework_helper_usage_sessions" ("homework_session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_helper_usage_sessions_learner_status_idx"
  ON "homework_helper_usage_sessions" ("learner_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homework_helper_usage_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "usage_session_id" uuid NOT NULL REFERENCES "homework_helper_usage_sessions"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "period_id" uuid NOT NULL REFERENCES "homework_helper_usage_periods"("id"),
  "kind" varchar(16) NOT NULL,
  "interval_start" timestamptz,
  "interval_end" timestamptz,
  "seconds_delta" integer NOT NULL DEFAULT 0,
  "idempotency_key" varchar(160),
  "source_platform" varchar(20),
  "occurred_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "homework_helper_usage_events_delta" CHECK ("seconds_delta" >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_helper_usage_events_session_idx"
  ON "homework_helper_usage_events" ("usage_session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_helper_usage_events_learner_period_idx"
  ON "homework_helper_usage_events" ("learner_id", "period_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "homework_helper_usage_events_idem_uq"
  ON "homework_helper_usage_events" ("idempotency_key") WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "parent_iep_report_bundles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "cadence" varchar(12) NOT NULL,
  "period_key" varchar(24) NOT NULL,
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  "time_zone" varchar(64) NOT NULL,
  "due_at" timestamptz NOT NULL,
  "plan_id" varchar(20) NOT NULL,
  "plan_version" varchar(40) NOT NULL,
  "evidence_state" varchar(20) NOT NULL,
  "missing" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "goals" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "recommendations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "content_hash" varchar(64) NOT NULL,
  "revision" integer NOT NULL DEFAULT 1,
  "generated_at" timestamptz NOT NULL DEFAULT now(),
  "source_as_of" timestamptz,
  "delivery_state" varchar(16) NOT NULL DEFAULT 'pending',
  "delivered_at" timestamptz,
  "delivery_attempts" integer NOT NULL DEFAULT 0,
  "last_delivery_error" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "parent_iep_report_bundles_cadence" CHECK ("cadence" IN ('weekly', 'monthly')),
  CONSTRAINT "parent_iep_report_bundles_evidence_state" CHECK ("evidence_state" IN ('sufficient', 'low_evidence', 'no_linked_goals')),
  CONSTRAINT "parent_iep_report_bundles_delivery_state" CHECK ("delivery_state" IN ('pending', 'delivered', 'failed')),
  CONSTRAINT "parent_iep_report_bundles_period" CHECK ("period_end" >= "period_start")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "parent_iep_report_bundles_learner_period_uq"
  ON "parent_iep_report_bundles" ("learner_id", "period_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "parent_iep_report_bundles_learner_due_idx"
  ON "parent_iep_report_bundles" ("learner_id", "due_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "parent_iep_report_bundles_delivery_idx"
  ON "parent_iep_report_bundles" ("delivery_state", "due_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "parent_iep_report_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "bundle_id" uuid NOT NULL REFERENCES "parent_iep_report_bundles"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "parent_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "channel" varchar(12) NOT NULL,
  "state" varchar(16) NOT NULL DEFAULT 'delivered',
  "error" text,
  "delivered_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "parent_iep_report_deliveries_channel" CHECK ("channel" IN ('in_app', 'email')),
  CONSTRAINT "parent_iep_report_deliveries_state" CHECK ("state" IN ('delivered', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "parent_iep_report_deliveries_once_uq"
  ON "parent_iep_report_deliveries" ("bundle_id", "parent_user_id", "channel");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "parent_iep_report_deliveries_learner_idx"
  ON "parent_iep_report_deliveries" ("learner_id");
--> statement-breakpoint
-- Privacy-erasure fence: writes for a learner under erasure are refused on the
-- new learner-keyed tables, exactly as on every other one (0353 / 0366 / 0417).
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   WHERE n.nspname='public' AND r.relkind IN ('r','p')
     AND r.relname IN ('homework_helper_usage_periods','homework_helper_usage_sessions','homework_helper_usage_events','parent_iep_report_bundles','parent_iep_report_deliveries')
     AND EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid=p.pronamespace WHERE pn.nspname='public' AND p.proname='aivo_check_privacy_fence')
     AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence')
 LOOP
   EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',t.relname);
 END LOOP;
END $$;
