-- Child-profile adaptive teaching (Oct 2026 pack — findings A03/A05/A06,
-- prompts B3/B4/B5/R4).
--
-- 1. learner_prerequisite_frontiers: the persisted, restart-safe result of
--    the bounded prerequisite walk for one learner + target skill — the
--    ordered probe/teach frontier, visited nodes, unresolved references and
--    the consumed probe/session budget. Optimistic-locked by `version`.
-- 2. lesson_shell_plan_revisions: every adaptive action the lesson shell
--    took on a learner signal (help control, repeated miss, input failure),
--    idempotent per (session_id, request_id), with the prior/new plan
--    version, the inserted steps, the return step and the evidence effect.
-- 3. concept_coverage_requests: reviewable coverage tasks for concept
--    requests no reviewed mapping covers. Tenant-scoped and de-duplicated;
--    deliberately carries no learner identity.
-- 4. entry_check_sessions.concept_id: entry checks become concept-scoped
--    (science/cells is the first) — the one-open-session rule is per
--    learner + domain + concept.

CREATE TABLE IF NOT EXISTS "learner_prerequisite_frontiers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "subject_key" text NOT NULL,
  "target_skill_id" text NOT NULL,
  "objective_id" text,
  "walk_version" text NOT NULL,
  "policy_version" text NOT NULL,
  "status" text NOT NULL,
  "frontier" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "visited" text[] DEFAULT ARRAY[]::text[] NOT NULL,
  "unresolved_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "cycles_detected" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "probes_used" integer DEFAULT 0 NOT NULL,
  "sessions_used" integer DEFAULT 0 NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "last_lesson_session_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "learner_prerequisite_frontiers_status_chk" CHECK ("status" IN ('clear','diagnose','teach_prerequisite','unresolved','adult_review_recommended'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learner_prerequisite_frontiers_target" ON "learner_prerequisite_frontiers" ("tenant_id", "learner_id", "subject_key", "target_skill_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "lesson_shell_plan_revisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "request_id" text NOT NULL,
  "base_plan_version" integer NOT NULL,
  "new_plan_version" integer NOT NULL,
  "disposition" text NOT NULL,
  "signal" text NOT NULL,
  "action" text NOT NULL,
  "reason" text NOT NULL,
  "support_class" text NOT NULL,
  "evidence_effect" text NOT NULL,
  "exposes_answer" boolean DEFAULT false NOT NULL,
  "target_step_id" text,
  "inserted_step_ids" text[] DEFAULT ARRAY[]::text[] NOT NULL,
  "cursor_step_id" text,
  "return_step_id" text,
  "policy_version" text NOT NULL,
  "decision" jsonb NOT NULL,
  "contract_digest" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "lesson_shell_plan_revisions_disposition_chk" CHECK ("disposition" IN ('inserted','in_place','refused'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lesson_shell_plan_revisions_request" ON "lesson_shell_plan_revisions" ("session_id", "request_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lesson_shell_plan_revisions_version" ON "lesson_shell_plan_revisions" ("session_id", "new_plan_version") WHERE "disposition" = 'inserted';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lesson_shell_plan_revisions_learner" ON "lesson_shell_plan_revisions" ("tenant_id", "learner_id", "created_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "concept_coverage_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "subject_key" text NOT NULL,
  "normalized_text" text NOT NULL,
  "reason" text NOT NULL,
  "registry_version" text NOT NULL,
  "intake_version" text NOT NULL,
  "status" text DEFAULT 'open' NOT NULL,
  "request_count" integer DEFAULT 1 NOT NULL,
  "first_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "concept_coverage_requests_status_chk" CHECK ("status" IN ('open','triaged','covered','declined')),
  CONSTRAINT "concept_coverage_requests_reason_chk" CHECK ("reason" IN ('no_mapping','outside_tutor_domain'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_concept_coverage_requests_open" ON "concept_coverage_requests" ("tenant_id", "subject_key", "normalized_text") WHERE "status" = 'open';
--> statement-breakpoint

ALTER TABLE "entry_check_sessions" ADD COLUMN IF NOT EXISTS "concept_id" text;
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_entry_check_sessions_open";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_entry_check_sessions_open" ON "entry_check_sessions" ("tenant_id", "learner_id", "domain", COALESCE("concept_id", '')) WHERE "status" IN ('offered','access_setup','active','paused');
