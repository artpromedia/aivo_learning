-- Workstream A4 (GL-A4-4) — the misconception model.
--
-- The curriculum graph could name what a learner should know (skills) but
-- had no vocabulary for the specific WRONG understandings that block them
-- — "multiplying always makes bigger", "the equals sign means 'the answer
-- comes next'". Without modeled misconceptions, a wrong answer is only a
-- lower probability; remediation cannot target the actual confusion, and
-- distractor design has nothing to encode.
--
-- One row per misconception, bound to the skill(s) it obstructs. The
-- `indicators` array carries observable evidence (typical wrong answers /
-- error patterns) so a scorer can RECOGNIZE the misconception rather than
-- guess it. Diagnosis stays evidence-driven: nothing here asserts a
-- learner holds a misconception, only what one looks like.
CREATE TABLE IF NOT EXISTS "curriculum_misconceptions" (
  "id" varchar(128) PRIMARY KEY NOT NULL,
  "subject" varchar(64) NOT NULL,
  "label" text NOT NULL,
  "description" text NOT NULL DEFAULT '',
  -- Observable signals: typical incorrect answers / error patterns.
  "indicators" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Authoring provenance for the research or standard this cites.
  "source" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_misconceptions_subject_idx"
  ON "curriculum_misconceptions" ("subject");
--> statement-breakpoint
-- Which skills a misconception obstructs. A misconception with no skill
-- link is authored-but-unbound (visible to authoring, inert for serving).
CREATE TABLE IF NOT EXISTS "curriculum_skill_misconceptions" (
  "skill_id" varchar(128) NOT NULL
    REFERENCES "curriculum_skills"("id") ON DELETE CASCADE,
  "misconception_id" varchar(128) NOT NULL
    REFERENCES "curriculum_misconceptions"("id") ON DELETE CASCADE,
  CONSTRAINT "curriculum_skill_misconceptions_pk"
    PRIMARY KEY ("skill_id", "misconception_id")
);
