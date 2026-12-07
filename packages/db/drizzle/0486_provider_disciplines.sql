-- DB-12 (DV11; audit TM5, DB3): typed provider disciplines and discipline
-- data templates.
--
-- `learner_therapists.discipline` is one of slp, ot, pt, bcba,
-- school_psychologist, tvi, tdhh, counselor. Existing rows keep their
-- free-text `specialty` and get no discipline: this migration does not guess
-- one from free text. A service sets it when an adult confirms it.
--
-- `discipline_data_templates` holds the data-collection template for each
-- discipline (articulation targets, sensory diet, vision and hearing access
-- and so on), as product content shared by every tenant. D5: content for
-- these learners stays unpublished until a named person signs. The database
-- holds that rule:
--   * `reviewed_by` and `reviewed_at` are set together, and only a reviewed
--     template can be published (`published_at` on or after `reviewed_at`);
--   * a reviewed template is never edited: its fields, discipline, version
--     and sign-off are fixed, and a change is a new version. A draft can be
--     edited until it is reviewed;
--   * publication and retirement, once set, are fixed; a reviewed template is
--     never deleted;
--   * one published, unretired template per discipline.
-- Readers serve only rows with `published_at IS NOT NULL AND retired_at IS
-- NULL`. This migration seeds no template: none has been signed.
--
-- `reviewed_by` has no ON DELETE action: a sign-off names its signer, so a
-- user who signed a template cannot be deleted while it is stored.
ALTER TABLE "learner_therapists" ADD COLUMN IF NOT EXISTS "discipline" varchar(40);
--> statement-breakpoint
ALTER TABLE "learner_therapists" DROP CONSTRAINT IF EXISTS "chk_learner_therapists_discipline";
--> statement-breakpoint
ALTER TABLE "learner_therapists" ADD CONSTRAINT "chk_learner_therapists_discipline" CHECK (
  "discipline" IS NULL OR "discipline" IN (
    'slp', 'ot', 'pt', 'bcba', 'school_psychologist', 'tvi', 'tdhh', 'counselor'
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_therapists_learner_discipline_idx"
  ON "learner_therapists" ("learner_id", "discipline") WHERE "discipline" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "discipline_data_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "discipline" varchar(40) NOT NULL,
  "version" integer NOT NULL,
  "fields" jsonb NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "reviewed_by" uuid REFERENCES "users"("id"),
  "reviewed_at" timestamptz,
  "published_at" timestamptz,
  "retired_at" timestamptz,
  CONSTRAINT "chk_discipline_data_templates_discipline" CHECK ("discipline" IN (
    'slp', 'ot', 'pt', 'bcba', 'school_psychologist', 'tvi', 'tdhh', 'counselor'
  )),
  CONSTRAINT "chk_discipline_data_templates_version" CHECK ("version" >= 1),
  CONSTRAINT "chk_discipline_data_templates_fields" CHECK (
    CASE WHEN jsonb_typeof("fields") = 'array' THEN jsonb_array_length("fields") > 0 ELSE false END
  ),
  CONSTRAINT "chk_discipline_data_templates_review_set_together" CHECK (("reviewed_by" IS NULL) = ("reviewed_at" IS NULL)),
  CONSTRAINT "chk_discipline_data_templates_published_reviewed" CHECK (
    "published_at" IS NULL OR ("reviewed_at" IS NOT NULL AND "published_at" >= "reviewed_at")
  ),
  CONSTRAINT "chk_discipline_data_templates_retired_published" CHECK (
    "retired_at" IS NULL OR "published_at" IS NULL OR "retired_at" >= "published_at"
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "discipline_data_templates_version_uidx"
  ON "discipline_data_templates" ("discipline", "version");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "discipline_data_templates_live_uidx"
  ON "discipline_data_templates" ("discipline")
  WHERE "published_at" IS NOT NULL AND "retired_at" IS NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_discipline_data_template_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."reviewed_at" IS NOT NULL THEN
      RAISE EXCEPTION 'discipline_data_template_signed: a reviewed template is kept; retire it instead'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."discipline" IS DISTINCT FROM OLD."discipline"
     OR NEW."version" IS DISTINCT FROM OLD."version"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
     OR (NEW."created_by" IS DISTINCT FROM OLD."created_by" AND NEW."created_by" IS NOT NULL) THEN
    RAISE EXCEPTION 'discipline_data_template_identity: discipline, version and creation are fixed'
      USING ERRCODE = '23514';
  END IF;
  IF OLD."reviewed_at" IS NOT NULL AND (
       NEW."fields" IS DISTINCT FROM OLD."fields"
       OR NEW."reviewed_by" IS DISTINCT FROM OLD."reviewed_by"
       OR NEW."reviewed_at" IS DISTINCT FROM OLD."reviewed_at") THEN
    RAISE EXCEPTION 'discipline_data_template_signed: a reviewed template is not edited; insert a new version for review'
      USING ERRCODE = '23514';
  END IF;
  IF (OLD."published_at" IS NOT NULL AND NEW."published_at" IS DISTINCT FROM OLD."published_at")
     OR (OLD."retired_at" IS NOT NULL AND NEW."retired_at" IS DISTINCT FROM OLD."retired_at") THEN
    RAISE EXCEPTION 'discipline_data_template_released: publication and retirement are fixed once set'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "discipline_data_templates_guard" ON "discipline_data_templates";
--> statement-breakpoint
CREATE TRIGGER "discipline_data_templates_guard"
  BEFORE UPDATE OR DELETE ON "discipline_data_templates"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_discipline_data_template_guard();
