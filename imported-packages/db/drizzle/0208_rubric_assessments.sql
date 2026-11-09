-- Workstream A6 (GL-A6-3) — multidimensional rubric assessments.
--
-- A rubric scores work across several INDEPENDENT dimensions (a writing
-- rubric: ideas, organization, conventions, voice). No table held that
-- vector, so multidimensional rubric state existed nowhere and any
-- consumer that wanted it had to collapse to a single number — destroying
-- the per-dimension signal a teacher acts on. This stores one row per
-- (assessment, dimension): the achieved ordinal level against a named
-- scale, supported vs independent channel, and who scored it. The
-- LearnerRubricState producer reassembles the vector; nothing here ever
-- means their average.
CREATE TABLE IF NOT EXISTS "rubric_assessment_dimensions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "rubric_id" varchar(128) NOT NULL,
  "artifact_id" varchar(128) NOT NULL,
  "dimension_id" varchar(64) NOT NULL,
  "level" integer NOT NULL,
  "level_max" integer NOT NULL,
  "scale_labels" jsonb NOT NULL,
  "evidence_channel" varchar(12) NOT NULL,
  "scored_by" uuid,
  "scored_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "rubric_assessment_dim_unique"
    UNIQUE ("artifact_id", "dimension_id", "evidence_channel")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rubric_assessment_learner_idx"
  ON "rubric_assessment_dimensions" ("learner_id", "rubric_id");
