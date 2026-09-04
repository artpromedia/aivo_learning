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
--   - 3 seed rows in `curriculum_misconceptions` (see block near the end of
--     this file) so the new FK from `learner_misconception_hypotheses` has
--     real vocabulary to reference for the math topic-match wiring.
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
--> statement-breakpoint
-- `curriculum_misconceptions` (0211) ships with ZERO seed rows (GL-A4-4 gap:
-- schema-only, unseeded). The new FK above makes that gap load-bearing: NO
-- hypothesis can be created for a misconception id that isn't already a
-- vocabulary row. Register the 3 math misconceptions subject-brain-svc's
-- existing static topic-match store already asserts exist
-- (services/subject-brain-svc/src/services/misconception-store.ts) under
-- their EXISTING ids, so the topic-match -> `considered` wiring (Workstream
-- 4 BUILD item 3) has a real vocabulary row to point at instead of failing
-- the FK on every call. This is not new invented content — it is the same
-- 3 misconceptions that store already ships, given a formal catalogue
-- entry. Idempotent; does not touch any other subject's rows.
INSERT INTO "curriculum_misconceptions" ("id", "subject", "label", "description", "indicators", "source")
VALUES
  (
    'perimeter_for_area',
    'math',
    'Confusing perimeter with area',
    'Learner applies the perimeter formula/reasoning when area was requested, or the area formula/reasoning when perimeter was requested.',
    '["uses 2*(l+w) when area was requested","uses l*w when perimeter was requested","answer has a linear unit where a squared unit was expected"]'::jsonb,
    'subject-brain-svc misconception-store.ts (Day-One Workstream 4 crosswalk)'
  ),
  (
    'radius_diameter_swap',
    'math',
    'Swapping radius and diameter',
    'Learner substitutes the diameter value where radius was requested, or the radius value where diameter was requested.',
    '["uses the diameter figure as the radius","uses the radius figure as the diameter"]'::jsonb,
    'subject-brain-svc misconception-store.ts (Day-One Workstream 4 crosswalk)'
  ),
  (
    'denominator_addition',
    'math',
    'Adding denominators when adding fractions',
    'Learner adds numerators and denominators directly (a/b + c/d = (a+c)/(b+d)) instead of finding a common denominator.',
    '["1/2 + 1/3 answered as 2/5","denominators added instead of a common denominator found"]'::jsonb,
    'subject-brain-svc misconception-store.ts (Day-One Workstream 4 crosswalk)'
  )
ON CONFLICT ("id") DO NOTHING;
