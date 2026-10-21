-- Complete Learning Experience E5 — My learning, my voice.
-- API owner: family-svc. Lifecycle owner: learning-svc N5 subscriber.
-- Contract: learner-voice/v1.
--
-- Learner-owned goals, optional reflections (skipping is first-class),
-- a revisioned support card, audience shares pinned to what the learner
-- previewed, and review items for conflicts with authorized requirements
-- (routed to existing owners — never silently applied). Statements are
-- expressions, not measured learning evidence. Additive; no backfill.
--
-- The goals table is "learner_voice_goals", not "learner_goals": deployed
-- databases already hold an unrelated legacy "learner_goals" table (and a
-- "learner_goals_learner_idx" index), so IF NOT EXISTS would silently adopt
-- the wrong table and then fail on its first index (staging heal audit,
-- 2026-10-21).

CREATE TABLE IF NOT EXISTS "learner_voice_goals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "statement" jsonb NOT NULL,
  "contributor_kind" text NOT NULL CHECK ("contributor_kind" IN ('learner','adult_assisted')),
  "contributor_user_id" uuid NOT NULL,
  "objective_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "project_id" uuid,
  "next_step" jsonb,
  "status" text NOT NULL CHECK ("status" IN ('active','paused','done','withdrawn')),
  "minutes_per_week" integer CHECK ("minutes_per_week" IS NULL OR ("minutes_per_week" > 0 AND "minutes_per_week" <= 1200)),
  "workload_fit" text DEFAULT 'unknown' NOT NULL CHECK ("workload_fit" IN ('fits','exceeds_capacity','unknown')),
  "client_request_id" text NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_voice_goals_client_uq" ON "learner_voice_goals" ("tenant_id","learner_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_voice_goals_learner_idx" ON "learner_voice_goals" ("tenant_id","learner_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_reflections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "goal_id" uuid REFERENCES "learner_voice_goals"("id"),
  "project_id" uuid,
  "portfolio_entry_id" uuid,
  "lesson_session_id" uuid,
  "artifact_revision_id" uuid,
  "responses" jsonb NOT NULL,
  "skipped" boolean DEFAULT false NOT NULL,
  "contributor_kind" text NOT NULL CHECK ("contributor_kind" IN ('learner','adult_assisted')),
  "contributor_user_id" uuid NOT NULL,
  "client_request_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_reflections_client_uq" ON "learner_reflections" ("tenant_id","learner_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_reflections_learner_idx" ON "learner_reflections" ("tenant_id","learner_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_support_card_revisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "revision" integer NOT NULL CHECK ("revision" > 0),
  "strengths" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "preferences" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "useful_supports" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "requests" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "contributor_kind" text NOT NULL CHECK ("contributor_kind" IN ('learner','adult_assisted')),
  "contributor_user_id" uuid NOT NULL,
  "is_current" boolean DEFAULT true NOT NULL,
  "client_request_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_support_card_revision_uq" ON "learner_support_card_revisions" ("tenant_id","learner_id","revision");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_support_card_current_uq" ON "learner_support_card_revisions" ("tenant_id","learner_id") WHERE "is_current";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_support_card_client_uq" ON "learner_support_card_revisions" ("tenant_id","learner_id","client_request_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_voice_shares" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "subject_kind" text NOT NULL CHECK ("subject_kind" IN ('support_card','goal','reflection')),
  "subject_id" uuid NOT NULL,
  "audience" text NOT NULL CHECK ("audience" IN ('guardians','teachers','care_team')),
  "audience_user_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "preview" jsonb NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('active','revoked')),
  "ack_status" text DEFAULT 'pending' NOT NULL CHECK ("ack_status" IN ('pending','acknowledged','routed_for_review')),
  "acknowledged_by_user_id" uuid,
  "acknowledged_at" timestamp with time zone,
  "created_by_kind" text NOT NULL CHECK ("created_by_kind" IN ('learner','adult_assisted')),
  "created_by_user_id" uuid NOT NULL,
  "revoked_at" timestamp with time zone,
  "client_request_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_voice_shares_client_uq" ON "learner_voice_shares" ("tenant_id","learner_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_voice_shares_learner_idx" ON "learner_voice_shares" ("tenant_id","learner_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_voice_review_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "share_id" uuid REFERENCES "learner_voice_shares"("id"),
  "support_card_revision_id" uuid,
  "goal_id" uuid,
  "request_key" text,
  "conflict_kind" text NOT NULL CHECK ("conflict_kind" IN ('would_remove_required_accommodation','conflicts_with_curriculum_authority','exceeds_workload_capacity','policy_requires_adult_involvement')),
  "detail" text,
  "status" text NOT NULL CHECK ("status" IN ('open','resolved','declined')),
  "routed_to" text NOT NULL CHECK ("routed_to" IN ('accommodation_change_request','guardian_review_task','teacher_review_task')),
  "routed_ref_id" text,
  "resolved_by_user_id" uuid,
  "resolved_at" timestamp with time zone,
  "resolution" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_voice_review_items_uq" ON "learner_voice_review_items" ("tenant_id","learner_id","conflict_kind","request_key","support_card_revision_id") WHERE "status" = 'open';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_voice_review_items_learner_idx" ON "learner_voice_review_items" ("tenant_id","learner_id","status");
