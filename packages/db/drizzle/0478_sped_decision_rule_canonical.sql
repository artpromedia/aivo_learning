-- DB-01 (CC9; audit TM1; requested by Devin for DV2): draft measurement
-- plans that still carry a legacy decision-rule name move to the canonical
-- rule, with a backup of every row changed.
--
-- DV2 closed the vocabulary (DECISION_RULE_KINDS in @aivo/iep-contracts):
-- consecutive_vs_aimline, trend_vs_aimline, mastery_criterion, gas_scale.
-- Two legacy names have a faithful canonical equivalent
-- (LEGACY_DECISION_RULE_ALIASES):
--   three_consecutive_below_aimline -> consecutive_vs_aimline {consecutive: 3}
--   three_consecutive_above_aimline -> consecutive_vs_aimline {consecutive: 3}
-- The team's own params win over the alias default, as in iep-svc's
-- calculator (`{ ...alias.params, ...plan.decisionRule.params }`).
--
-- Only plans whose version is still a `draft` change. A signed version
-- (active, superseded, historical, voided) keeps its names: it is a legal
-- record, and iep-svc reads its alias at compute time. `four_point_trend`
-- and `custom` have no faithful equivalent and are left for the case manager
-- to choose; iep-svc asks for that choice.
--
-- A changed draft's stored content_hash no longer matches its content, and
-- iep-svc refuses to activate it (WAVE1-CONTENT-HASH-INTEGRITY) until the
-- hash is stamped again. SQL cannot recompute that hash. iep-svc re-stamps
-- each version listed in the backup table with refreshDraftContentHash
-- (DV2). Until then those drafts fail closed: they cannot be activated.
--
-- `updated_by` is cleared on each changed row so no person is credited with
-- an edit a migration made; the backup row keeps the previous editor.
CREATE TABLE IF NOT EXISTS "sped_measurement_plan_rule_repairs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_measurement_plans"("id") ON DELETE CASCADE,
  "version_id" uuid NOT NULL,
  "previous_kind" varchar(60) NOT NULL,
  "previous_params" jsonb NOT NULL,
  "previous_updated_at" timestamptz NOT NULL,
  "previous_updated_by" uuid,
  "repaired_kind" varchar(60) NOT NULL,
  "repaired_params" jsonb NOT NULL,
  "version_content_hash_before" varchar(80) NOT NULL,
  "migration" varchar(80) NOT NULL DEFAULT '0478_sped_decision_rule_canonical',
  "repaired_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_measurement_plan_rule_repairs_plan_uidx"
  ON "sped_measurement_plan_rule_repairs" ("plan_id", "migration");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_measurement_plan_rule_repairs_version_idx"
  ON "sped_measurement_plan_rule_repairs" ("tenant_id", "version_id");
--> statement-breakpoint
ALTER TABLE "sped_measurement_plan_rule_repairs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sped_measurement_plan_rule_repairs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_measurement_plan_rule_repairs_tenant" ON "sped_measurement_plan_rule_repairs";
--> statement-breakpoint
CREATE POLICY "sped_measurement_plan_rule_repairs_tenant" ON "sped_measurement_plan_rule_repairs"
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
     WHERE r.relname = 'sped_measurement_plan_rule_repairs' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.sped_measurement_plan_rule_repairs
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
--> statement-breakpoint
-- The repair itself: back up, then change, in one statement so the two can
-- never disagree. Re-running changes nothing (no draft keeps a legacy alias).
WITH legacy AS (
  SELECT p."id", p."tenant_id", p."learner_id", p."version_id",
         p."decision_rule_kind", p."decision_rule_params", p."updated_at", p."updated_by",
         v."content_hash",
         jsonb_build_object('consecutive', 3)
           || CASE WHEN jsonb_typeof(p."decision_rule_params") = 'object' THEN p."decision_rule_params" ELSE '{}'::jsonb END
           AS repaired_params
    FROM "sped_measurement_plans" p
    JOIN "sped_iep_versions" v ON v."id" = p."version_id"
   WHERE v."state" = 'draft'
     AND p."decision_rule_kind" IN ('three_consecutive_below_aimline', 'three_consecutive_above_aimline')
     -- A learner under an erasure fence is being deleted; the fence would
     -- refuse the write and stop the migration.
     AND NOT EXISTS (SELECT 1 FROM "privacy_erasure_fences" f WHERE f."subject_id" = p."learner_id")
   FOR UPDATE OF p
), backup AS (
  INSERT INTO "sped_measurement_plan_rule_repairs"
    ("tenant_id", "learner_id", "plan_id", "version_id", "previous_kind", "previous_params",
     "previous_updated_at", "previous_updated_by", "repaired_kind", "repaired_params", "version_content_hash_before")
  SELECT "tenant_id", "learner_id", "id", "version_id", "decision_rule_kind", "decision_rule_params",
         "updated_at", "updated_by", 'consecutive_vs_aimline', repaired_params, "content_hash"
    FROM legacy
  ON CONFLICT ("plan_id", "migration") DO NOTHING
  RETURNING "plan_id", "repaired_params"
)
UPDATE "sped_measurement_plans" p
   SET "decision_rule_kind" = 'consecutive_vs_aimline',
       "decision_rule_params" = b."repaired_params",
       "updated_at" = now(),
       "updated_by" = NULL
  FROM backup b
 WHERE p."id" = b."plan_id";
