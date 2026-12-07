-- DB-03 (DV4, CC5; audit LM1, LM3, LM4, LM5, AT8, AT9, HM2, HM3, HM4, SL4,
-- PX1, TM9; decisions D1 and D15): the stored multi-axis support profile and
-- the evidence behind it.
--
-- `learners.support_profile` holds one `LearnerSupportProfile`
-- (packages/aivo-intelligence-contracts/src/learner-support.ts), validated by
-- the writer with `learnerSupportProfileSchema`. It is NULL until a profile is
-- written. `functioning_level` stays as the presentation hint for old rows; no
-- runtime decision reads it once a profile exists (D1).
--
-- Rules the database holds, so no writer can skip them:
--   * the four profile columns are set together: a profile has a revision, a
--     time and (when a person wrote it) an author; no profile, none of them;
--   * the profile is an object about this learner (`learnerId` is the row id)
--     with a numeric contract `version`;
--   * `support_profile_version` is a revision counter: the first profile is
--     revision 1 and each change raises it by exactly one, so two writers
--     cannot both save over revision n (the loser's UPDATE ... WHERE
--     support_profile_version = n matches nothing);
--   * D15: `healthSafety` holds only the two yes/no flags. No medication,
--     dose, diagnosis or medical note is stored, in the profile or in
--     evidence.
--
-- `learner_support_evidence` is append-only: each row is one statement about
-- one profile field (section = `SUPPORT_PROVENANCE_SECTIONS`, source =
-- `SUPPORT_EVIDENCE_SOURCES`). A correction is a newer row. Rows go with the
-- learner on deletion; tenant-scoped with FORCE ROW LEVEL SECURITY and the
-- privacy-erasure fence.
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "support_profile" jsonb;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "support_profile_version" integer;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "support_profile_updated_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "support_profile_updated_by" uuid REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_support_profile_set_together";
--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "chk_learners_support_profile_set_together" CHECK (
  ("support_profile" IS NULL) = ("support_profile_version" IS NULL)
  AND ("support_profile" IS NULL) = ("support_profile_updated_at" IS NULL)
  AND ("support_profile" IS NOT NULL OR "support_profile_updated_by" IS NULL)
);
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_support_profile_shape";
--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "chk_learners_support_profile_shape" CHECK (
  "support_profile" IS NULL OR COALESCE(
    jsonb_typeof("support_profile") = 'object'
    AND jsonb_typeof("support_profile" -> 'version') = 'number'
    AND "support_profile" ->> 'learnerId' = "id"::text
    AND "support_profile_version" >= 1,
    false
  )
);
--> statement-breakpoint
-- D15: only the two flags, and only as booleans. A profile without a
-- healthSafety object is malformed and is refused too. Each JSON check is
-- wrapped in COALESCE(..., false): a CHECK passes on NULL, and a missing key
-- reads as NULL.
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_support_profile_health_d15";
--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "chk_learners_support_profile_health_d15" CHECK (
  "support_profile" IS NULL OR COALESCE(
    jsonb_typeof("support_profile" -> 'healthSafety') = 'object'
    AND (("support_profile" -> 'healthSafety') - 'seizurePlanOnFile' - 'checkWhenUnresponsive') = '{}'::jsonb
    AND jsonb_typeof("support_profile" -> 'healthSafety' -> 'seizurePlanOnFile') = 'boolean'
    AND jsonb_typeof("support_profile" -> 'healthSafety' -> 'checkWhenUnresponsive') = 'boolean',
    false
  )
);
--> statement-breakpoint
-- Revision counter: the first profile is 1, each change is the previous
-- revision plus one, and the revision never moves without a change. Clearing
-- the profile (all four columns NULL) is allowed; the next profile starts
-- again at 1.
CREATE OR REPLACE FUNCTION public.aivo_learner_support_profile_revision()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  previous integer := CASE WHEN TG_OP = 'UPDATE' THEN OLD."support_profile_version" END;
  changed boolean := TG_OP = 'INSERT' OR NEW."support_profile" IS DISTINCT FROM OLD."support_profile";
BEGIN
  IF NEW."support_profile" IS NULL THEN
    RETURN NEW;
  END IF;
  IF changed AND NEW."support_profile_version" IS DISTINCT FROM COALESCE(previous, 0) + 1 THEN
    RAISE EXCEPTION 'learner_support_profile_revision: a changed profile is revision % (got %)',
      COALESCE(previous, 0) + 1, NEW."support_profile_version"
      USING ERRCODE = '40001';
  END IF;
  IF NOT changed AND NEW."support_profile_version" IS DISTINCT FROM previous THEN
    RAISE EXCEPTION 'learner_support_profile_revision: the revision moves only when the profile changes'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learners_support_profile_revision" ON "learners";
--> statement-breakpoint
CREATE TRIGGER "learners_support_profile_revision"
  BEFORE INSERT OR UPDATE OF "support_profile", "support_profile_version" ON "learners"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_learner_support_profile_revision();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_support_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "axis" varchar(24) NOT NULL,
  "field" varchar(80) NOT NULL,
  "value" jsonb NOT NULL,
  "source" varchar(16) NOT NULL,
  "source_ref" varchar(200),
  "reporter_role" varchar(40) NOT NULL,
  "recorded_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "recorded_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_learner_support_evidence_axis" CHECK ("axis" IN (
    'communication', 'access', 'sensory', 'regulation', 'energy', 'healthSafety',
    'earlyLearning', 'academic', 'contentExclusions'
  )),
  CONSTRAINT "chk_learner_support_evidence_source" CHECK ("source" IN ('intake', 'baseline', 'care_team', 'session', 'iep')),
  CONSTRAINT "chk_learner_support_evidence_field" CHECK (length(btrim("field")) > 0),
  CONSTRAINT "chk_learner_support_evidence_reporter_role" CHECK (length(btrim("reporter_role")) > 0),
  CONSTRAINT "chk_learner_support_evidence_health_d15" CHECK (
    "axis" <> 'healthSafety'
    OR ("field" IN ('seizurePlanOnFile', 'checkWhenUnresponsive') AND jsonb_typeof("value") = 'boolean')
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_support_evidence_learner_idx"
  ON "learner_support_evidence" ("tenant_id", "learner_id", "axis", "field", "recorded_at");
--> statement-breakpoint
-- Evidence keeps the learner's tenant: a row cannot point at a learner in
-- another tenant.
CREATE OR REPLACE FUNCTION public.aivo_learner_support_evidence_scope()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'learner_support_evidence_scope: the learner is not in this tenant'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_support_evidence_scope" ON "learner_support_evidence";
--> statement-breakpoint
CREATE TRIGGER "learner_support_evidence_scope"
  BEFORE INSERT ON "learner_support_evidence"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_learner_support_evidence_scope();
--> statement-breakpoint
-- Append-only: a stored statement is never edited. Deletion stays possible so
-- the rows go with the learner.
CREATE OR REPLACE FUNCTION public.aivo_learner_support_evidence_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learner_support_evidence_append_only: evidence is not edited; record a newer row'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_support_evidence_append_only" ON "learner_support_evidence";
--> statement-breakpoint
CREATE TRIGGER "learner_support_evidence_append_only"
  BEFORE UPDATE ON "learner_support_evidence"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_learner_support_evidence_append_only();
--> statement-breakpoint
ALTER TABLE "learner_support_evidence" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "learner_support_evidence" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_support_evidence_tenant" ON "learner_support_evidence";
--> statement-breakpoint
CREATE POLICY "learner_support_evidence_tenant" ON "learner_support_evidence"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- Privacy-erasure fence, matching every other subject-keyed table.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g
      JOIN pg_class r ON r.oid = g.tgrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'learner_support_evidence' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.learner_support_evidence
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
