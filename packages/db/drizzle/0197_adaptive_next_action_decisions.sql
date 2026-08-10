-- Workstream A7 (adaptive intelligence engine) — decisions are data.
--
-- adaptive_next_action_decisions: one row per next-best-action decision made
-- by learning-svc's deterministic skill sequencer. Persists the COMPLETE
-- evaluated candidate set (detail capped at the sequencer's cap with an
-- explicit candidate_detail_truncated flag; excluded_counts tallies are
-- always complete), the selection method + machine reason codes, the walk
-- window, and the exact version pins the decision rested on. Pins follow the
-- AIVO-P1-11 house convention: nullable, NULL = truthfully unknown, never
-- fabricated. This row is the durable state an AppliedDecisionReceipt points
-- at.
CREATE TABLE IF NOT EXISTS "adaptive_next_action_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "subject_id" text NOT NULL,
  "tutor_key" text NOT NULL,
  "action_kind" text DEFAULT 'lesson' NOT NULL,
  "selection_method" text DEFAULT 'deterministic-scorer' NOT NULL,
  "sequencer_version" text NOT NULL,
  "planner_version" text NOT NULL,
  "selected_skill_id" text,
  "selection_reason_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "excluded_counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "total_considered" integer DEFAULT 0 NOT NULL,
  "candidate_detail_truncated" boolean DEFAULT false NOT NULL,
  "used_nearest_band_fallback" boolean DEFAULT false NOT NULL,
  "delivery_level" text NOT NULL,
  "grade_target" text NOT NULL,
  "profile_version" integer,
  "profile_revision_id" uuid,
  "brain_state_id" text,
  "brain_version" integer,
  "brain_approval_status" varchar(40),
  "observed_state_version" integer,
  "access_plan_version" text,
  "decided_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_next_action_decisions_learner_idx" ON "adaptive_next_action_decisions" ("learner_id","decided_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_next_action_decisions_session_idx" ON "adaptive_next_action_decisions" ("lesson_session_id");
