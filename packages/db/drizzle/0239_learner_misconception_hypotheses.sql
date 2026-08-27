-- Day-One Workstream 4 — the learner-specific misconception hypothesis
-- lifecycle (subject-brain-svc).
--
-- `curriculum_misconceptions` (0211) names what a misconception LOOKS like;
-- nothing before this migration asserted that a specific learner holds one.
-- This migration adds:
--   - `learner_misconception_hypotheses`: one mutable current-state row per
--     (tenant, learner, misconception, skill) — the hypothesis lifecycle
--     (considered -> suspected -> supported-by-evidence -> refuted /
--     remediation-active -> resolved -> recurring). The identity tuple is
--     reused across the whole lifecycle so a resolved hypothesis that
--     reappears becomes `recurring` on the SAME row, not a new one.
--   - `learner_misconception_evidence`: append-only raw evidence log
--     (every detector report, including access-barrier-flagged and
--     contradicting reports, for audit completeness even though barrier
--     evidence never influences the hypothesis).
--   - `learner_misconception_hypothesis_events`: append-only transition
--     audit log, one row per status change.
CREATE TABLE IF NOT EXISTS "learner_misconception_hypotheses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "subject_id" text NOT NULL,
  "skill_id" text NOT NULL,
  -- StandardRef[] ({framework, code}) — @aivo/aivo-intelligence-contracts shape.
  "standard_refs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Canonical id from curriculum_misconceptions — never invented.
  "misconception_id" varchar(128) NOT NULL
    REFERENCES "curriculum_misconceptions"("id"),
  "status" varchar(30) NOT NULL DEFAULT 'considered',
  -- Calibrated P(learner holds this misconception). NULL = honestly uncalibrated.
  "confidence" real,
  "calibration_version" text,
  "supporting_evidence_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "contradicting_evidence_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "first_observed_at" timestamp DEFAULT now() NOT NULL,
  "last_observed_at" timestamp DEFAULT now() NOT NULL,
  "detector_versions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "reason_codes" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "remediation_recipe_id" text,
  "remediation_version" text,
  "verification_due_at" timestamp,
  "resolution_evidence_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "resolved_at" timestamp,
  "observed_state_version" integer,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learner_misconception_hypothesis_identity"
  ON "learner_misconception_hypotheses" ("tenant_id","learner_id","misconception_id","skill_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_misconception_hypotheses_learner"
  ON "learner_misconception_hypotheses" ("tenant_id","learner_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_misconception_hypotheses_misconception"
  ON "learner_misconception_hypotheses" ("misconception_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_misconception_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "hypothesis_id" uuid NOT NULL
    REFERENCES "learner_misconception_hypotheses"("id") ON DELETE CASCADE,
  "misconception_id" varchar(128) NOT NULL,
  "skill_id" text NOT NULL,
  "evidence_id" text NOT NULL,
  "session_id" text,
  "source_service" text,
  "reason_code" text,
  "detector_version" text,
  "specificity" varchar(16) NOT NULL DEFAULT 'low',
  "is_contradiction" boolean NOT NULL DEFAULT false,
  "is_access_barrier" boolean NOT NULL DEFAULT false,
  "accepted_as_evidence" boolean NOT NULL DEFAULT true,
  "observed_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learner_misconception_evidence_dedup"
  ON "learner_misconception_evidence" ("hypothesis_id","evidence_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_misconception_evidence_hypothesis"
  ON "learner_misconception_evidence" ("hypothesis_id","observed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_misconception_evidence_learner"
  ON "learner_misconception_evidence" ("tenant_id","learner_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_misconception_hypothesis_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "hypothesis_id" uuid NOT NULL
    REFERENCES "learner_misconception_hypotheses"("id") ON DELETE CASCADE,
  "from_status" varchar(30),
  "to_status" varchar(30) NOT NULL,
  "reason_codes" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "evidence_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "detector_version" text,
  "occurred_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_misconception_hyp_events_hypothesis"
  ON "learner_misconception_hypothesis_events" ("hypothesis_id","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_misconception_hyp_events_learner"
  ON "learner_misconception_hypothesis_events" ("tenant_id","learner_id","occurred_at");
