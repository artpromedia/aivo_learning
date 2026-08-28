-- 0240_holiday_learning_domain — syllabus-sync WS10/11.
--
-- Storage for the parent-approved holiday-learning plan domain
-- (packages/db/src/schema/holiday-learning.ts):
--
--   holiday_learning_preferences     one row per learner: the family's break
--                                    availability + workload preferences
--   holiday_learning_plans           lifecycle DRAFT → APPROVED → ACTIVE ⇄
--                                    PAUSED → ENDED; replan = NEW row
--                                    (plan_version + 1, supersedes_plan_id)
--   holiday_learning_plan_items      dated activities (planned | completed |
--                                    skipped | moved | missed)
--   holiday_learning_progress_events append-only progress + lifecycle log,
--                                    unique idempotency_key (mark replays are
--                                    no-ops)
--
-- Partial unique index: at most ONE live plan per (learner, break) — a race
-- between two drafts becomes a constraint violation, never two live plans.

CREATE TABLE IF NOT EXISTS "holiday_learning_preferences" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "parent_id" uuid REFERENCES "users"("id"),
  "timezone" varchar(64) NOT NULL,
  "preferred_days" jsonb DEFAULT '[]'::jsonb,
  "preferred_time_windows" jsonb DEFAULT '[]'::jsonb,
  "max_minutes_per_day" integer NOT NULL DEFAULT 20,
  "rest_days" jsonb DEFAULT '[]'::jsonb,
  "travel_or_offline_days" jsonb DEFAULT '[]'::jsonb,
  "subject_priorities" jsonb DEFAULT '{}'::jsonb,
  "planning_mode" varchar(24) DEFAULT 'balanced',
  "reminder_preferences" varchar(24) DEFAULT 'day_before',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "holiday_learning_preferences_learner_uq"
  ON "holiday_learning_preferences" ("learner_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "holiday_learning_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "calendar_id" uuid REFERENCES "school_calendars"("id"),
  "break_id" uuid REFERENCES "school_calendar_breaks"("id"),
  "plan_version" integer NOT NULL DEFAULT 1,
  -- DRAFT | APPROVED | ACTIVE | PAUSED | ENDED
  "status" varchar(16) NOT NULL DEFAULT 'DRAFT',
  "start_date" date,
  "end_date" date,
  "timezone" varchar(64),
  "curriculum_version_ids" jsonb DEFAULT '[]'::jsonb,
  "pacing_plan_ids" jsonb DEFAULT '[]'::jsonb,
  "profile_revision_id" uuid,
  "brain_state_id" uuid,
  "brain_version" integer,
  "generation_policy_version" varchar(64),
  -- Recommendation inputs by NAME only — never raw learner data.
  "source_snapshot" jsonb DEFAULT '{}'::jsonb,
  "total_minutes" integer DEFAULT 0,
  "parent_approved_by" uuid,
  "parent_approved_at" timestamp with time zone,
  "activated_at" timestamp with time zone,
  "paused_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "supersedes_plan_id" uuid,
  "rationale" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "holiday_learning_plans_learner_status_idx"
  ON "holiday_learning_plans" ("learner_id", "status");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "holiday_learning_plans_break_idx"
  ON "holiday_learning_plans" ("break_id");
--> statement-breakpoint

-- At most one live plan per (learner, break): a concurrent second draft for
-- the same break is a constraint violation the route maps to 409
-- plan_already_exists. ENDED plans fall out of the predicate, so replan
-- (old → ENDED, new → ACTIVE in one tx) stays legal.
CREATE UNIQUE INDEX IF NOT EXISTS "holiday_learning_plans_live_per_break_uq"
  ON "holiday_learning_plans" ("learner_id", "break_id")
  WHERE "status" IN ('DRAFT', 'APPROVED', 'ACTIVE', 'PAUSED');
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "holiday_learning_plan_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "holiday_learning_plans"("id") ON DELETE CASCADE,
  "planned_date" date NOT NULL,
  "order_index" integer NOT NULL DEFAULT 0,
  "subject" varchar(64) NOT NULL,
  -- review | practice | preview | game
  "activity_type" varchar(16) NOT NULL,
  "minutes" integer NOT NULL,
  "curriculum_version_id" uuid,
  "unit_id" uuid,
  "objective_ids" jsonb DEFAULT '[]'::jsonb,
  "standard_codes" jsonb DEFAULT '[]'::jsonb,
  "source_item_id" uuid,
  "priority" integer DEFAULT 0,
  "required_or_optional" varchar(16) DEFAULT 'optional',
  "adaptation_plan" jsonb DEFAULT '{}'::jsonb,
  "rationale" text,
  -- planned | completed | skipped | moved | missed
  "status" varchar(16) NOT NULL DEFAULT 'planned',
  "completed_at" timestamp with time zone,
  "moved_from_date" date,
  "evidence" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "holiday_learning_plan_items_plan_day_idx"
  ON "holiday_learning_plan_items" ("plan_id", "planned_date", "order_index");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "holiday_learning_progress_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "plan_id" uuid NOT NULL REFERENCES "holiday_learning_plans"("id") ON DELETE CASCADE,
  "item_id" uuid REFERENCES "holiday_learning_plan_items"("id") ON DELETE SET NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  -- HOLIDAY_PROGRESS_EVENT_TYPES (item_started … plan_ended)
  "event_type" varchar(32) NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb,
  "idempotency_key" varchar(160) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "holiday_learning_progress_events_idem_uq"
  ON "holiday_learning_progress_events" ("idempotency_key");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "holiday_learning_progress_events_plan_idx"
  ON "holiday_learning_progress_events" ("plan_id", "created_at");
