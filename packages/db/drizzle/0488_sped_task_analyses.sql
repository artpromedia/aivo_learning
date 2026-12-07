-- DB-05 (DV9; audit TM6): task analyses for the IEP team, so a skill can be
-- taught and measured step by step (`learner_trial_records.task_analysis_step_id`
-- names a step).
--
-- `sped_task_analyses`: one task analysis for one learner, optionally under a
-- plan and goal, taught by forward, backward or total-task chaining.
-- `sped_task_analysis_steps`: its ordered steps, each with a description and
-- an optional mastery criterion.
--
-- The database holds:
--   * the learner is in the row's tenant, and every step belongs to an
--     analysis for the same tenant and learner (composite foreign key);
--   * an analysis's learner, plan, goal, chaining and creation are fixed;
--     once retired it does not change and takes no new step;
--   * a step is never edited, because trials recorded against it would
--     change meaning: a different sequence is a new analysis. A step that a
--     trial names is never deleted;
--   * one step per position within an analysis.
-- A task analysis written by the IEP team for one learner is that team's
-- record, not product content, so it needs no D5 sign-off.
--
-- plan_id and goal_id carry no foreign key: the IEP tables are versioned in
-- iep-svc (as in learner_trial_records). The learner foreign key has no ON
-- DELETE action, like learner_trial_records and sped_goal_observations: what
-- happens to IEP records after a deletion request is a records decision.
-- Both tables are tenant-scoped with FORCE ROW LEVEL SECURITY and the
-- privacy-erasure fence.
CREATE TABLE IF NOT EXISTS "sped_task_analyses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "plan_id" uuid,
  "goal_id" uuid,
  "title" varchar(200) NOT NULL,
  "chaining" varchar(10) NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "retired_at" timestamptz,
  CONSTRAINT "chk_sped_task_analyses_chaining" CHECK ("chaining" IN ('forward', 'backward', 'total')),
  CONSTRAINT "chk_sped_task_analyses_title" CHECK (length(btrim("title")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_task_analyses_scope_uidx"
  ON "sped_task_analyses" ("id", "tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_task_analyses_learner_goal_idx"
  ON "sped_task_analyses" ("tenant_id", "learner_id", "goal_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_task_analysis_steps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "task_analysis_id" uuid NOT NULL,
  "position" integer NOT NULL,
  "description" text NOT NULL,
  "mastery_criterion" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "sped_task_analysis_steps_analysis_fk" FOREIGN KEY ("task_analysis_id", "tenant_id", "learner_id")
    REFERENCES "sped_task_analyses" ("id", "tenant_id", "learner_id") ON DELETE CASCADE,
  CONSTRAINT "chk_sped_task_analysis_steps_position" CHECK ("position" >= 1),
  CONSTRAINT "chk_sped_task_analysis_steps_description" CHECK (length(btrim("description")) > 0),
  CONSTRAINT "chk_sped_task_analysis_steps_criterion" CHECK ("mastery_criterion" IS NULL OR length(btrim("mastery_criterion")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_task_analysis_steps_position_uidx"
  ON "sped_task_analysis_steps" ("task_analysis_id", "position");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_task_analysis_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
    ) THEN
      RAISE EXCEPTION 'sped_task_analysis_scope: the learner is not in this tenant'
        USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."tenant_id" IS DISTINCT FROM OLD."tenant_id"
     OR NEW."learner_id" IS DISTINCT FROM OLD."learner_id"
     OR NEW."plan_id" IS DISTINCT FROM OLD."plan_id"
     OR NEW."goal_id" IS DISTINCT FROM OLD."goal_id"
     OR NEW."chaining" IS DISTINCT FROM OLD."chaining"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
     OR (NEW."created_by" IS DISTINCT FROM OLD."created_by" AND NEW."created_by" IS NOT NULL) THEN
    RAISE EXCEPTION 'sped_task_analysis_fixed: learner, plan, goal, chaining and creation are fixed; write a new analysis'
      USING ERRCODE = '23514';
  END IF;
  IF OLD."retired_at" IS NOT NULL AND (
       NEW."retired_at" IS DISTINCT FROM OLD."retired_at" OR NEW."title" IS DISTINCT FROM OLD."title") THEN
    RAISE EXCEPTION 'sped_task_analysis_retired: a retired analysis does not change'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_task_analyses_guard" ON "sped_task_analyses";
--> statement-breakpoint
CREATE TRIGGER "sped_task_analyses_guard"
  BEFORE INSERT OR UPDATE ON "sped_task_analyses"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_task_analysis_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_task_analysis_step_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (
      SELECT 1 FROM public.sped_task_analyses a WHERE a."id" = NEW."task_analysis_id" AND a."retired_at" IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'sped_task_analysis_retired: a retired analysis takes no new step'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'sped_task_analysis_step_fixed: a step is not edited; write a new analysis for a different sequence'
      USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.learner_trial_records t WHERE t."task_analysis_step_id" = OLD."id") THEN
    RAISE EXCEPTION 'sped_task_analysis_step_recorded: trials are recorded against this step; retire the analysis instead'
      USING ERRCODE = '23503';
  END IF;
  RETURN OLD;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_task_analysis_steps_guard" ON "sped_task_analysis_steps";
--> statement-breakpoint
CREATE TRIGGER "sped_task_analysis_steps_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "sped_task_analysis_steps"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_task_analysis_step_guard();
--> statement-breakpoint
ALTER TABLE "sped_task_analyses" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sped_task_analyses" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_task_analyses_tenant" ON "sped_task_analyses";
--> statement-breakpoint
CREATE POLICY "sped_task_analyses_tenant" ON "sped_task_analyses"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "sped_task_analysis_steps" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sped_task_analysis_steps" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_task_analysis_steps_tenant" ON "sped_task_analysis_steps";
--> statement-breakpoint
CREATE POLICY "sped_task_analysis_steps_tenant" ON "sped_task_analysis_steps"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- Privacy-erasure fence, matching every other subject-keyed table.
DO $$
DECLARE
  t text;
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) THEN
    FOREACH t IN ARRAY ARRAY['sped_task_analyses', 'sped_task_analysis_steps'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_trigger g
          JOIN pg_class r ON r.oid = g.tgrelid
          JOIN pg_namespace n ON n.oid = r.relnamespace
         WHERE n.nspname = 'public' AND r.relname = t AND g.tgname = 'aivo_privacy_erasure_fence'
      ) THEN
        EXECUTE format(
          'CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',
          t);
      END IF;
    END LOOP;
  END IF;
END $$;
