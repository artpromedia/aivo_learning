-- Day-One Adaptive Intelligence — web-local Today Plan + retention checks
-- (design_handoff_aivo_day_one_intelligence backend deps 1–2, self-contained
-- topology). Plans are one row per (tenant, learner, day) with deterministic
-- regeneration; plan/retention mutations are append-only events whose row id
-- doubles as the operation-receipt id, idempotent on (tenant_id, client_op_id).
-- Retention checks snapshot ONE real scored mcq step from a completed lesson;
-- the correctness key lives in step_json server-side and never leaves.
CREATE TABLE IF NOT EXISTS "web_adaptive_daily_plans" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "plan_date" text NOT NULL,
  "items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "policy_version" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "web_adaptive_plan_events" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "plan_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "item_id" text NOT NULL,
  "event_type" text NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "client_op_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "web_retention_checks" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "session_id" text NOT NULL,
  "tutor_slug" text NOT NULL,
  "subject" text DEFAULT '' NOT NULL,
  "step_id" text NOT NULL,
  "skill_code" text DEFAULT '' NOT NULL,
  "step_json" jsonb NOT NULL,
  "cycle" integer DEFAULT 1 NOT NULL,
  "scheduled_for" timestamp with time zone NOT NULL,
  "attempt_count" integer DEFAULT 0 NOT NULL,
  "outcome" text,
  "responded_at" timestamp with time zone,
  "next_review_at" timestamp with time zone,
  "policy_version" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "web_retention_events" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "check_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "event_type" text NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "client_op_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_adaptive_plan_day_uq" ON "web_adaptive_daily_plans" USING btree ("tenant_id","learner_id","plan_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_adaptive_plan_event_plan_idx" ON "web_adaptive_plan_events" USING btree ("plan_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_adaptive_plan_event_op_uq" ON "web_adaptive_plan_events" USING btree ("tenant_id","client_op_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_retention_check_cycle_uq" ON "web_retention_checks" USING btree ("tenant_id","session_id","step_id","cycle");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_retention_check_due_idx" ON "web_retention_checks" USING btree ("tenant_id","learner_id","scheduled_for");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_retention_event_check_idx" ON "web_retention_events" USING btree ("check_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_retention_event_op_uq" ON "web_retention_events" USING btree ("tenant_id","client_op_id");
