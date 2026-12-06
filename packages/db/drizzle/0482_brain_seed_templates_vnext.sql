-- DB-16 (CX1; audit LM1; decisions D1 and D12): master brain seeds that do
-- not depend on the functioning level.
--
-- Until now each legacy level had its own seed (brain-svc SEED_TEMPLATES and
-- any stored rows): NON_VERBAL had no math or reading domain and three
-- tutors, LOW_VERBAL lost history and coding, SUPPORTED added simplified
-- language. Eye gaze, switch access or sign language therefore decided what
-- a child was taught (LM1).
--
-- This migration adds one new row per legacy level, all five with the same
-- content: the academic domains and tutors of the STANDARD seed, no
-- accommodations (those come from the support profile, D1), no curriculum
-- focus, and no knowledge-tracing prior override. Each sits above every
-- existing row for its level, at version max(2, highest + 1), so brain-svc
-- (`load_master_template`) and the SQL Discovery path
-- (`stage_discovery_brain`), which both take the highest version, use it for
-- every new brain. Tutors a plan does not entitle are filtered at runtime by
-- plan entitlement (CX1), not by the seed.
--
-- Existing rows are kept unchanged for lineage and D12 amendment proposals.
-- `seed_generation` tells them apart:
--   * 'legacy_level'       every row that existed before this migration
--                          (retired; brains built from them, or from the
--                          in-code fallback with no master_brain_version, are
--                          the D12 population);
--   * 'support_profile_v1' the rows added here and any later neutral seed;
--   * NULL                 a row written later by code that does not set the
--                          column (test fixtures). It can never sit at or
--                          above a level's neutral seed (trigger below).
--
-- The database holds:
--   * a 'support_profile_v1' row carries the five domains and seven tutors,
--     no accommodations, an empty functional curriculum and no priors;
--   * no new row is labelled 'legacy_level';
--   * once a level has a neutral seed, a row at or above its version must be
--     'support_profile_v1', so an old-style upgrade cannot become the latest
--     seed again;
--   * seed rows are never edited in place; a change is a new version.
ALTER TABLE "brain_seed_templates" ADD COLUMN IF NOT EXISTS "seed_generation" varchar(32);
--> statement-breakpoint
UPDATE "brain_seed_templates" SET "seed_generation" = 'legacy_level' WHERE "seed_generation" IS NULL;
--> statement-breakpoint
ALTER TABLE "brain_seed_templates" DROP CONSTRAINT IF EXISTS "chk_brain_seed_templates_generation";
--> statement-breakpoint
ALTER TABLE "brain_seed_templates" ADD CONSTRAINT "chk_brain_seed_templates_generation"
  CHECK ("seed_generation" IS NULL OR "seed_generation" IN ('legacy_level', 'support_profile_v1'));
--> statement-breakpoint
ALTER TABLE "brain_seed_templates" DROP CONSTRAINT IF EXISTS "chk_brain_seed_templates_neutral";
--> statement-breakpoint
-- COALESCE(..., false): a CHECK passes on NULL, and a missing key reads as NULL.
ALTER TABLE "brain_seed_templates" ADD CONSTRAINT "chk_brain_seed_templates_neutral" CHECK (
  "seed_generation" IS DISTINCT FROM 'support_profile_v1' OR COALESCE(
    jsonb_typeof("template" -> 'mastery_levels') = 'object'
    AND ("template" -> 'mastery_levels') ?& ARRAY['math', 'ela', 'science', 'history', 'coding']
    AND jsonb_typeof("template" -> 'active_tutors') = 'array'
    AND ("template" -> 'active_tutors') @> '["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony"]'::jsonb
    AND ("template" -> 'active_accommodations') = '[]'::jsonb
    AND ("template" -> 'functional_curriculum') = '{}'::jsonb
    AND COALESCE("kt_priors", '{}'::jsonb) = '{}'::jsonb,
    false
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_brain_seed_templates_generation"
  ON "brain_seed_templates" ("functioning_level", "seed_generation", "version");
--> statement-breakpoint
INSERT INTO "brain_seed_templates" ("name", "grade_band", "functioning_level", "template", "version", "kt_priors", "seed_generation")
SELECT
  'Master brain — ' || lvl.level || ' (support profile v1)',
  'ALL',
  lvl.level,
  '{"mastery_levels": {"math": 0.0, "ela": 0.0, "science": 0.0, "history": 0.0, "coding": 0.0},
    "active_accommodations": [],
    "active_tutors": ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony"],
    "functional_curriculum": {}}'::jsonb,
  GREATEST(2, COALESCE((SELECT max(s."version") FROM "brain_seed_templates" s WHERE s."functioning_level" = lvl.level), 0) + 1),
  '{}'::jsonb,
  'support_profile_v1'
FROM (VALUES ('STANDARD'), ('SUPPORTED'), ('LOW_VERBAL'), ('NON_VERBAL'), ('PRE_SYMBOLIC')) AS lvl(level)
WHERE NOT EXISTS (
  SELECT 1 FROM "brain_seed_templates" s
   WHERE s."functioning_level" = lvl.level AND s."seed_generation" = 'support_profile_v1'
);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_brain_seed_template_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  neutral_version integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'brain_seed_template_immutable: a master brain seed is not edited; insert a new version'
      USING ERRCODE = '23514';
  END IF;
  IF NEW."seed_generation" = 'legacy_level' THEN
    RAISE EXCEPTION 'brain_seed_template_legacy: no new seed may be labelled legacy_level (DB-16)'
      USING ERRCODE = '23514';
  END IF;
  SELECT min(s."version") INTO neutral_version
    FROM public.brain_seed_templates s
   WHERE s."functioning_level" = NEW."functioning_level" AND s."seed_generation" = 'support_profile_v1';
  IF neutral_version IS NOT NULL
     AND NEW."seed_generation" IS DISTINCT FROM 'support_profile_v1'
     AND NEW."version" >= neutral_version THEN
    RAISE EXCEPTION 'brain_seed_template_not_neutral: % has a support_profile_v1 seed at version %; a seed at or above it must be support_profile_v1 (D1, DB-16)',
      NEW."functioning_level", neutral_version
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "brain_seed_templates_guard" ON "brain_seed_templates";
--> statement-breakpoint
CREATE TRIGGER "brain_seed_templates_guard"
  BEFORE INSERT OR UPDATE ON "brain_seed_templates"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_brain_seed_template_guard();
