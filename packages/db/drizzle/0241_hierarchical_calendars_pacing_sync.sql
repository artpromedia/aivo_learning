-- 0241_hierarchical_calendars_pacing_sync — syllabus-sync WS8/WS9 (Slice 5).
--
-- 1. Hierarchical academic calendars: school_calendars gains scope_type +
--    scope_id (DISTRICT | SCHOOL | CLASSROOM | LEARNER). Effective-calendar
--    resolution walks precedence LEARNER > CLASSROOM > SCHOOL > DISTRICT.
--    Every existing row migrates losslessly to scope_type='LEARNER' with
--    scope_id = learner_id::text; learner_id stays populated (and required)
--    for learner-scoped rows, becomes NULL-able for the wider scopes.
--
-- 2. Publication→pacing orchestration (transactional outbox consumer):
--    pacing_curriculum_event_log records every processed curriculum event
--    exactly once (unique idempotency_key — replays are observable no-ops),
--    and learner_pacing_plans pins the curriculum assignment/version its
--    week map was paced against. When a publication event supersedes that
--    pin the plan is flagged rebase_required — the divergence is surfaced,
--    never silent. Lesson targets are unaffected: they re-resolve live
--    through the canonical resolver on every session.

ALTER TABLE "school_calendars"
  ADD COLUMN IF NOT EXISTS "scope_type" varchar(16) NOT NULL DEFAULT 'LEARNER';
--> statement-breakpoint
ALTER TABLE "school_calendars"
  ADD COLUMN IF NOT EXISTS "scope_id" varchar(100);
--> statement-breakpoint
UPDATE "school_calendars" SET "scope_id" = "learner_id"::text WHERE "scope_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "school_calendars" ALTER COLUMN "scope_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "school_calendars" ALTER COLUMN "learner_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "school_calendars"
  ADD CONSTRAINT "school_calendars_scope_type_check"
  CHECK ("scope_type" IN ('DISTRICT', 'SCHOOL', 'CLASSROOM', 'LEARNER'));
--> statement-breakpoint
-- A learner-scoped calendar must still name its learner (FK + cascade intact).
ALTER TABLE "school_calendars"
  ADD CONSTRAINT "school_calendars_learner_scope_check"
  CHECK ("scope_type" <> 'LEARNER' OR "learner_id" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "school_calendars_scope_idx"
  ON "school_calendars" ("scope_type", "scope_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "pacing_curriculum_event_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "idempotency_key" varchar(160) NOT NULL,
  "event_type" varchar(64) NOT NULL,
  "aggregate_id" varchar(64),
  "tenant_id" uuid,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- {affectedLearners, plansPinned, plansFlagged, plansDetached}
  "outcome" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "processed_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "pacing_curriculum_event_log_key_uq" UNIQUE ("idempotency_key")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pacing_curriculum_event_log_aggregate_idx"
  ON "pacing_curriculum_event_log" ("aggregate_id");
--> statement-breakpoint

ALTER TABLE "learner_pacing_plans"
  ADD COLUMN IF NOT EXISTS "curriculum_assignment_id" uuid
    REFERENCES "curriculum_assignments"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans"
  ADD COLUMN IF NOT EXISTS "curriculum_version_id" uuid;
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans"
  ADD COLUMN IF NOT EXISTS "curriculum_authority" varchar(24);
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans"
  ADD COLUMN IF NOT EXISTS "curriculum_synced_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans"
  ADD COLUMN IF NOT EXISTS "rebase_state" varchar(16) NOT NULL DEFAULT 'in_sync';
--> statement-breakpoint
ALTER TABLE "learner_pacing_plans"
  ADD CONSTRAINT "learner_pacing_plans_rebase_state_check"
  CHECK ("rebase_state" IN ('in_sync', 'rebase_required', 'detached'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_pacing_plans_curriculum_assignment_idx"
  ON "learner_pacing_plans" ("curriculum_assignment_id");
