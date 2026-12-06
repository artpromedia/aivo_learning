-- DB-21 (DV10; audit TM4; decision D9): an MTSS intervention belongs to a
-- tenant and can be tied to the learner's MTSS plan. DB-09 (0484) listed
-- both columns but added neither.
--
--   interventions.tenant_id     backfilled from the learner, then NOT NULL;
--   interventions.sped_plan_id  nullable, the learner's mtss_tier2 or
--                               mtss_tier3 plan.
--
-- The writers that predate this migration (identity-svc district routes and
-- tests) do not name a tenant, so an insert without one takes the learner's
-- tenant. The database refuses:
--   * a tenant that is not the learner's;
--   * a plan that belongs to another learner or tenant, or that is not an
--     MTSS plan (an IEP or 504 plan carries services and accommodations,
--     not tiered interventions);
--   * a tier that differs from the linked plan's tier (2 for mtss_tier2,
--     3 for mtss_tier3).
-- Row-level security is not enabled here: the existing district reads in
-- identity-svc, admin-svc and recommendation-svc do not set app.tenant_id.
-- DB-17 (the RLS backstop) adds it once those readers are checked.
ALTER TABLE "interventions" ADD COLUMN IF NOT EXISTS "tenant_id" uuid REFERENCES "tenants"("id");
--> statement-breakpoint
UPDATE "interventions" i SET "tenant_id" = l."tenant_id"
  FROM "learners" l
 WHERE l."id" = i."learner_id" AND i."tenant_id" IS NULL;
--> statement-breakpoint
DO $$
DECLARE
  unscoped bigint;
BEGIN
  SELECT count(*) INTO unscoped FROM "interventions" WHERE "tenant_id" IS NULL;
  IF unscoped > 0 THEN
    RAISE EXCEPTION 'intervention_tenant_backfill: % intervention rows have no learner to take a tenant from', unscoped;
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "interventions" ALTER COLUMN "tenant_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "interventions" ADD COLUMN IF NOT EXISTS "sped_plan_id" uuid REFERENCES "sped_iep_plans"("id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_interventions_tenant_learner" ON "interventions" ("tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_interventions_sped_plan" ON "interventions" ("sped_plan_id") WHERE "sped_plan_id" IS NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_intervention_scope()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  learner_tenant uuid;
  plan record;
  plan_tier integer;
BEGIN
  SELECT l."tenant_id" INTO learner_tenant FROM public.learners l WHERE l."id" = NEW."learner_id";
  IF NEW."tenant_id" IS NULL THEN
    NEW."tenant_id" := learner_tenant;
  ELSIF learner_tenant IS NOT NULL AND NEW."tenant_id" <> learner_tenant THEN
    RAISE EXCEPTION 'intervention_scope: the learner is not in this tenant'
      USING ERRCODE = '23503';
  END IF;
  IF NEW."sped_plan_id" IS NOT NULL THEN
    SELECT p."tenant_id", p."learner_id", p."plan_type" INTO plan
      FROM public.sped_iep_plans p WHERE p."id" = NEW."sped_plan_id";
    IF FOUND THEN
      IF plan."tenant_id" <> NEW."tenant_id" OR plan."learner_id" <> NEW."learner_id" THEN
        RAISE EXCEPTION 'intervention_plan_scope: the plan belongs to another learner or tenant'
          USING ERRCODE = '23503';
      END IF;
      IF plan."plan_type" NOT IN ('mtss_tier2', 'mtss_tier3') THEN
        RAISE EXCEPTION 'intervention_plan_type: an intervention is tied only to an MTSS plan, not %', plan."plan_type"
          USING ERRCODE = '23514';
      END IF;
      plan_tier := CASE plan."plan_type" WHEN 'mtss_tier2' THEN 2 ELSE 3 END;
      IF NEW."tier" <> plan_tier THEN
        RAISE EXCEPTION 'intervention_plan_tier: tier % does not match the % plan', NEW."tier", plan."plan_type"
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "interventions_scope" ON "interventions";
--> statement-breakpoint
CREATE TRIGGER "interventions_scope"
  BEFORE INSERT OR UPDATE OF "tenant_id", "learner_id", "sped_plan_id", "tier" ON "interventions"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_intervention_scope();
