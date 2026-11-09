-- 14-Tutor Agentic Completeness: versioned learning plans + post-session
-- outcome records (Prompt 0A — TutorLearningPlanner / TutorOutcomeUpdater).
--
-- tutor_learning_plans: one row per (plan_id, plan_version). Revisions
-- INSERT the next version — prior versions are never updated, so every
-- version a learner ran under replays byte-for-byte. `document` is the
-- contract-validated TutorLearningPlanV2; promoted columns are lookup-only.
--
-- tutor_outcome_records: the TutorOutcomeRecordV1 bundle the outcome
-- updater composes at close — skill/misconception/transfer evidence with
-- supported vs independent channels separated at capture, modality
-- effectiveness, the anchored retention schedule, and human-gated adult
-- recommendations. Complements tutor_agent_outcomes (telemetry loop);
-- never replaces it.

CREATE TABLE IF NOT EXISTS "tutor_learning_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "plan_id" uuid NOT NULL,
  "plan_version" integer NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "session_id" uuid REFERENCES "tutor_sessions"("id"),
  "tutor_key" varchar(32) NOT NULL,
  -- active | superseded | completed | abandoned
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "document" jsonb NOT NULL,
  -- The TutorPlanRevision that produced this version (NULL for v1).
  "revision" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "tutor_learning_plans_plan_version_uq"
  ON "tutor_learning_plans" ("plan_id", "plan_version");
CREATE INDEX IF NOT EXISTS "tutor_learning_plans_session_idx"
  ON "tutor_learning_plans" ("session_id");
CREATE INDEX IF NOT EXISTS "tutor_learning_plans_learner_idx"
  ON "tutor_learning_plans" ("learner_id", "tutor_key");

CREATE TABLE IF NOT EXISTS "tutor_outcome_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "session_id" uuid NOT NULL REFERENCES "tutor_sessions"("id"),
  "tutor_key" varchar(32) NOT NULL,
  "plan_id" uuid NOT NULL,
  "plan_version" integer NOT NULL,
  "document" jsonb NOT NULL,
  -- Next scheduled retrieval checkpoint, denormalized for the scheduler.
  "next_review_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "tutor_outcome_records_session_idx"
  ON "tutor_outcome_records" ("session_id");
CREATE INDEX IF NOT EXISTS "tutor_outcome_records_learner_idx"
  ON "tutor_outcome_records" ("learner_id", "tutor_key");
CREATE INDEX IF NOT EXISTS "tutor_outcome_records_review_idx"
  ON "tutor_outcome_records" ("next_review_at");
