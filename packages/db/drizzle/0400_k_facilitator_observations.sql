-- K facilitator observations (K6; docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md).
-- Owner: assessment-svc (routes/prek-observations.ts writes + reads).
--
-- The PreK observation evidence table (0390) also carries KINDERGARTEN
-- facilitator observations: an adult records what a K learner did on a
-- PRE_SYMBOLIC lesson step, on the same four-state ladder. Rows are kept
-- apart by `grade_band` ('PRE_K' | 'K'): statuses are derived per grade
-- band, and the K rows are adult-reported, informational evidence that
-- NEVER writes the learner's curriculum alignment (no band, no theta, no
-- placement). Existing rows are PreK (the column default).
--
-- `skill_id` of a K row names a skill with gradeBand "K" of one of the
-- kindergarten graphs listed below (validated against @aivo/skill-graphs
-- by the service before any insert; the CHECK pins the graph id set).
-- `source` gains 'facilitator_observation' — the K stage's default.
ALTER TABLE "prek_observation_evidence"
  ADD COLUMN IF NOT EXISTS "grade_band" varchar(8) NOT NULL DEFAULT 'PRE_K';
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence" DROP CONSTRAINT IF EXISTS "chk_prek_observation_graph";
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence" ADD CONSTRAINT "chk_prek_observation_graph" CHECK (
  "graph_id" LIKE 'k12w5-prek-%'
  OR "graph_id" IN (
    'ccss-math-k', 'ccss-ela-k', 'ccss-writing-k-8', 'ngss-k2-physical-science', 'casel-sel-k2',
    'c3-social-studies-k2', 'csta-coding-k2', 'k12w1-math-k-8', 'k12w1-reading-k-8', 'k12w1-writing-k-8',
    'k12w1-science-k-8', 'k12w1-social-studies-k-8', 'k12w1-sel-k-8', 'k12w2-coding-k-8', 'k12w2-speech-k-8',
    'k12w2-geography-k-8', 'k12w2-music-k-8', 'k12w2-physical-education-k-8', 'k12w2-world-languages-k-8',
    'k12w2-engineering-k-8', 'k12w2-executive-function-k-8', 'k12w2-life-k-8', 'k12w2-art-k-8'
  )
);
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence" DROP CONSTRAINT IF EXISTS "chk_prek_observation_source";
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence" ADD CONSTRAINT "chk_prek_observation_source" CHECK (
  "source" IN ('adult_observation', 'first_lesson_probe', 'play_discovery', 'facilitator_observation')
);
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence" DROP CONSTRAINT IF EXISTS "chk_prek_observation_grade_band";
--> statement-breakpoint
ALTER TABLE "prek_observation_evidence" ADD CONSTRAINT "chk_prek_observation_grade_band" CHECK (
  "grade_band" IN ('PRE_K', 'K')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_prek_observation_evidence_learner_band_subject"
  ON "prek_observation_evidence" ("learner_id", "grade_band", "subject", "observed_at");
