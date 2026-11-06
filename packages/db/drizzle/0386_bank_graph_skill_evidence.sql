-- Curriculum identity on the assessment bank + per-skill baseline evidence
-- (BD-3 items 1–3).
-- Owner: assessment-svc (write), learning-svc lesson planner (read).
--
-- 1. assessment_bank_items gains the skill-graph identity the red-team found
--    missing: `graph_skill_id` (the @aivo/skill-graphs catalogue id, filled by
--    the import from the ADJUDICATED crosswalk's "mapped" entries only —
--    needs_review/unmapped stay NULL, never guessed) and `sub_domain` (the
--    graph's sub-domain grouping, e.g. a CCSS math domain). `standard_code`
--    already exists (and stops being dropped by the bank loader).
--
-- 2. baseline_skill_evidence — one row per ANSWERED baseline item that
--    carries a graph_skill_id: outcome (correct | incorrect | skipped) plus
--    the item's difficulty, written atomically inside the baseline finalize
--    transaction. This is EVIDENCE, not mastery: the `baseline:<subject>`
--    learner_skill_mastery anchors are untouched (mastery-svc and
--    recommendation-svc depend on them), and the lesson planner reads these
--    rows to target the first lessons at real missed skills.
ALTER TABLE "assessment_bank_items"
  ADD COLUMN IF NOT EXISTS "graph_skill_id" varchar(160),
  ADD COLUMN IF NOT EXISTS "sub_domain" varchar(96);

CREATE TABLE IF NOT EXISTS "baseline_skill_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "subject" varchar(48) NOT NULL,
  "graph_skill_id" varchar(160) NOT NULL,
  "sub_domain" varchar(96),
  "item_key" varchar(96) NOT NULL,
  -- correct | incorrect | skipped (a skip is a self-regulation move, recorded
  -- honestly and never scored as wrong).
  "outcome" varchar(16) NOT NULL,
  "difficulty" double precision,
  "standard_code" varchar(64),
  "bank_version" varchar(32),
  "source" varchar(32) NOT NULL DEFAULT 'baseline_v2',
  "answered_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379/0381/0384).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'baseline_skill_evidence' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.baseline_skill_evidence
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_baseline_skill_evidence_session_item"
  ON "baseline_skill_evidence" ("session_id", "item_key");
CREATE INDEX IF NOT EXISTS "idx_baseline_skill_evidence_learner_skill"
  ON "baseline_skill_evidence" ("learner_id", "graph_skill_id");
CREATE INDEX IF NOT EXISTS "idx_baseline_skill_evidence_learner_subject"
  ON "baseline_skill_evidence" ("learner_id", "subject");
