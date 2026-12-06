-- DB-15 (CC9; audit EL1, EC1; requested by Devin for DV16): the parent's
-- notice language on the plan, a recorded reason when a notice cannot be
-- translated, and one spelling for the speech or language category.
--
-- 1. sped_iep_plans.parent_notice_language: the language (BCP 47 tag) the
--    team records for written notice to the parent, with who recorded it and
--    when. IDEA requires notice in the parent's native language or other
--    mode of communication unless that is clearly not feasible
--    (34 CFR 300.503(c)). iep-svc defaults a new notice to it (DV16). All
--    three columns are set together or not at all.
--
-- 2. sped_notices.translation_not_feasible_*: when the team decides a
--    translation is clearly not feasible, it records why, who decided and
--    when, and the notice's `translation` is `not_feasible`. The database
--    holds the pairing: `not_feasible` if and only if a non-blank reason, a
--    recorder and a time are present. Nothing here decides when a reason is
--    good enough; iep-svc and the team do.
--
-- 3. Category repair (EC1): assessment-svc stored `speech_language_impairment`
--    and iep-svc's federal baseline spells `speech_or_language_impairment`.
--    The same category, spelled the iep-svc way, in:
--      iep_evaluations.decision_categories   (jsonb array)
--      iep_profiles.disability_categories    (jsonb array)
--      iep_records.disability_category       (text)
--      sped_iep_plans.eligibility_primary_category / _secondary_category
--    Only that exact spelling (trimmed, any case) changes; arrays keep their
--    order and lose a duplicate. Every changed value is copied first into
--    disability_category_repairs. `updated_at` is left alone: no person
--    edited these records. A learner under an erasure fence is skipped.
ALTER TABLE "sped_iep_plans"
  ADD COLUMN IF NOT EXISTS "parent_notice_language" varchar(30),
  ADD COLUMN IF NOT EXISTS "parent_notice_language_recorded_by" uuid,
  ADD COLUMN IF NOT EXISTS "parent_notice_language_recorded_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" DROP CONSTRAINT IF EXISTS "chk_sped_iep_plans_parent_notice_language";
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" ADD CONSTRAINT "chk_sped_iep_plans_parent_notice_language" CHECK (
  ("parent_notice_language" IS NULL
     AND "parent_notice_language_recorded_by" IS NULL
     AND "parent_notice_language_recorded_at" IS NULL)
  OR ("parent_notice_language" IS NOT NULL
     AND length(btrim("parent_notice_language")) > 0
     AND "parent_notice_language_recorded_by" IS NOT NULL
     AND "parent_notice_language_recorded_at" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "sped_notices"
  ADD COLUMN IF NOT EXISTS "translation_not_feasible_reason" text,
  ADD COLUMN IF NOT EXISTS "translation_not_feasible_recorded_by" uuid,
  ADD COLUMN IF NOT EXISTS "translation_not_feasible_recorded_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "sped_notices" DROP CONSTRAINT IF EXISTS "chk_sped_notices_translation_not_feasible";
--> statement-breakpoint
ALTER TABLE "sped_notices" ADD CONSTRAINT "chk_sped_notices_translation_not_feasible" CHECK (
  ("translation" = 'not_feasible') = ("translation_not_feasible_reason" IS NOT NULL)
  AND ("translation_not_feasible_reason" IS NULL OR (
        length(btrim("translation_not_feasible_reason")) > 0
    AND "translation_not_feasible_recorded_by" IS NOT NULL
    AND "translation_not_feasible_recorded_at" IS NOT NULL))
  AND ("translation_not_feasible_reason" IS NOT NULL OR (
        "translation_not_feasible_recorded_by" IS NULL
    AND "translation_not_feasible_recorded_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "disability_category_repairs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "source_table" varchar(40) NOT NULL,
  "source_id" uuid NOT NULL,
  "source_column" varchar(60) NOT NULL,
  "previous_value" jsonb NOT NULL,
  "repaired_value" jsonb NOT NULL,
  "migration" varchar(80) NOT NULL DEFAULT '0480_language_and_category',
  "repaired_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_disability_category_repairs_source" CHECK ("source_table" IN (
    'iep_evaluations', 'iep_profiles', 'iep_records', 'sped_iep_plans'
  ))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "disability_category_repairs_source_uidx"
  ON "disability_category_repairs" ("source_table", "source_id", "source_column", "migration");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "disability_category_repairs_learner_idx"
  ON "disability_category_repairs" ("tenant_id", "learner_id");
--> statement-breakpoint
ALTER TABLE "disability_category_repairs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "disability_category_repairs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "disability_category_repairs_tenant" ON "disability_category_repairs";
--> statement-breakpoint
CREATE POLICY "disability_category_repairs_tenant" ON "disability_category_repairs"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'disability_category_repairs' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.disability_category_repairs
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;

--> statement-breakpoint
WITH target AS (
  SELECT t."id", t."tenant_id" AS "tenant_id", t."learner_id", t."decision_categories" AS previous,
         (SELECT jsonb_agg(m.e ORDER BY m.first_ord)
            FROM (SELECT x.e, min(x.ord) AS first_ord
                    FROM (SELECT CASE WHEN jsonb_typeof(a.e) = 'string'
                                       AND lower(btrim(a.e #>> '{}')) = 'speech_language_impairment'
                                      THEN to_jsonb('speech_or_language_impairment'::text)
                                      ELSE a.e END AS e,
                                 a.ord
                            FROM jsonb_array_elements(t."decision_categories") WITH ORDINALITY AS a(e, ord)) x
                   GROUP BY x.e) m) AS repaired
    FROM "iep_evaluations" t
   WHERE jsonb_typeof(t."decision_categories") = 'array'
     AND EXISTS (
       SELECT 1 FROM jsonb_array_elements(t."decision_categories") AS a(e)
        WHERE jsonb_typeof(a.e) = 'string' AND lower(btrim(a.e #>> '{}')) = 'speech_language_impairment'
     )
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" f WHERE f."subject_id" = t."learner_id")
   FOR UPDATE OF t
), backup AS (
  INSERT INTO "disability_category_repairs"
    ("tenant_id", "learner_id", "source_table", "source_id", "source_column", "previous_value", "repaired_value")
  SELECT "tenant_id", "learner_id", 'iep_evaluations', "id", 'decision_categories', previous, repaired FROM target
  ON CONFLICT ("source_table", "source_id", "source_column", "migration") DO NOTHING
  RETURNING "source_id", "repaired_value"
)
UPDATE "iep_evaluations" t
   SET "decision_categories" = b."repaired_value"
  FROM backup b
 WHERE t."id" = b."source_id";
--> statement-breakpoint
WITH target AS (
  SELECT t."id", l."tenant_id" AS "tenant_id", t."learner_id", t."disability_categories" AS previous,
         (SELECT jsonb_agg(m.e ORDER BY m.first_ord)
            FROM (SELECT x.e, min(x.ord) AS first_ord
                    FROM (SELECT CASE WHEN jsonb_typeof(a.e) = 'string'
                                       AND lower(btrim(a.e #>> '{}')) = 'speech_language_impairment'
                                      THEN to_jsonb('speech_or_language_impairment'::text)
                                      ELSE a.e END AS e,
                                 a.ord
                            FROM jsonb_array_elements(t."disability_categories") WITH ORDINALITY AS a(e, ord)) x
                   GROUP BY x.e) m) AS repaired
    FROM "iep_profiles" t
    JOIN "learners" l ON l."id" = t."learner_id"
   WHERE jsonb_typeof(t."disability_categories") = 'array'
     AND EXISTS (
       SELECT 1 FROM jsonb_array_elements(t."disability_categories") AS a(e)
        WHERE jsonb_typeof(a.e) = 'string' AND lower(btrim(a.e #>> '{}')) = 'speech_language_impairment'
     )
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" f WHERE f."subject_id" = t."learner_id")
   FOR UPDATE OF t
), backup AS (
  INSERT INTO "disability_category_repairs"
    ("tenant_id", "learner_id", "source_table", "source_id", "source_column", "previous_value", "repaired_value")
  SELECT "tenant_id", "learner_id", 'iep_profiles', "id", 'disability_categories', previous, repaired FROM target
  ON CONFLICT ("source_table", "source_id", "source_column", "migration") DO NOTHING
  RETURNING "source_id", "repaired_value"
)
UPDATE "iep_profiles" t
   SET "disability_categories" = b."repaired_value"
  FROM backup b
 WHERE t."id" = b."source_id";
--> statement-breakpoint
WITH target AS (
  SELECT t."id", l."tenant_id" AS "tenant_id", t."learner_id", t."disability_category" AS previous
    FROM "iep_records" t
    JOIN "learners" l ON l."id" = t."learner_id"
   WHERE lower(btrim(t."disability_category")) = 'speech_language_impairment'
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" f WHERE f."subject_id" = t."learner_id")
   FOR UPDATE OF t
), backup AS (
  INSERT INTO "disability_category_repairs"
    ("tenant_id", "learner_id", "source_table", "source_id", "source_column", "previous_value", "repaired_value")
  SELECT "tenant_id", "learner_id", 'iep_records', "id", 'disability_category', to_jsonb(previous),
         to_jsonb('speech_or_language_impairment'::text)
    FROM target
  ON CONFLICT ("source_table", "source_id", "source_column", "migration") DO NOTHING
  RETURNING "source_id"
)
UPDATE "iep_records" t
   SET "disability_category" = 'speech_or_language_impairment'
  FROM backup b
 WHERE t."id" = b."source_id";
--> statement-breakpoint
WITH target AS (
  SELECT t."id", t."tenant_id" AS "tenant_id", t."learner_id", t."eligibility_primary_category" AS previous
    FROM "sped_iep_plans" t
   WHERE lower(btrim(t."eligibility_primary_category")) = 'speech_language_impairment'
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" f WHERE f."subject_id" = t."learner_id")
   FOR UPDATE OF t
), backup AS (
  INSERT INTO "disability_category_repairs"
    ("tenant_id", "learner_id", "source_table", "source_id", "source_column", "previous_value", "repaired_value")
  SELECT "tenant_id", "learner_id", 'sped_iep_plans', "id", 'eligibility_primary_category', to_jsonb(previous),
         to_jsonb('speech_or_language_impairment'::text)
    FROM target
  ON CONFLICT ("source_table", "source_id", "source_column", "migration") DO NOTHING
  RETURNING "source_id"
)
UPDATE "sped_iep_plans" t
   SET "eligibility_primary_category" = 'speech_or_language_impairment'
  FROM backup b
 WHERE t."id" = b."source_id";
--> statement-breakpoint
WITH target AS (
  SELECT t."id", t."tenant_id" AS "tenant_id", t."learner_id", t."eligibility_secondary_category" AS previous
    FROM "sped_iep_plans" t
   WHERE lower(btrim(t."eligibility_secondary_category")) = 'speech_language_impairment'
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" f WHERE f."subject_id" = t."learner_id")
   FOR UPDATE OF t
), backup AS (
  INSERT INTO "disability_category_repairs"
    ("tenant_id", "learner_id", "source_table", "source_id", "source_column", "previous_value", "repaired_value")
  SELECT "tenant_id", "learner_id", 'sped_iep_plans', "id", 'eligibility_secondary_category', to_jsonb(previous),
         to_jsonb('speech_or_language_impairment'::text)
    FROM target
  ON CONFLICT ("source_table", "source_id", "source_column", "migration") DO NOTHING
  RETURNING "source_id"
)
UPDATE "sped_iep_plans" t
   SET "eligibility_secondary_category" = 'speech_or_language_impairment'
  FROM backup b
 WHERE t."id" = b."source_id";
