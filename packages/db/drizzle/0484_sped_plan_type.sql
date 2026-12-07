-- DB-09 (DV10; audit TM4; decision D9): a plan's type. IEP, Section 504 and
-- MTSS tier 2 and tier 3 plans share the plan pipeline (DV7). Every existing
-- plan is an IEP, which is the default.
--
-- Rules the database holds:
--   * the type is one of iep, section_504, mtss_tier2, mtss_tier3;
--   * a plan's type never changes. An IEP does not become a 504 plan in
--     place (each has its own legal process); the team opens a new plan.
--
-- It lives on the plan row, not on a version table, so it does not join
-- iep-svc's VERSION_CONTENT_COLUMNS.
ALTER TABLE "sped_iep_plans" ADD COLUMN IF NOT EXISTS "plan_type" varchar(20) NOT NULL DEFAULT 'iep';
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" DROP CONSTRAINT IF EXISTS "chk_sped_iep_plans_plan_type";
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" ADD CONSTRAINT "chk_sped_iep_plans_plan_type"
  CHECK ("plan_type" IN ('iep', 'section_504', 'mtss_tier2', 'mtss_tier3'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sped_iep_plans_learner_type"
  ON "sped_iep_plans" ("tenant_id", "learner_id", "plan_type");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_plan_type_fixed()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."plan_type" IS DISTINCT FROM OLD."plan_type" THEN
    RAISE EXCEPTION 'sped_plan_type_fixed: a plan''s type never changes; open a new plan'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_iep_plans_plan_type_fixed" ON "sped_iep_plans";
--> statement-breakpoint
CREATE TRIGGER "sped_iep_plans_plan_type_fixed"
  BEFORE UPDATE OF "plan_type" ON "sped_iep_plans"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_plan_type_fixed();
