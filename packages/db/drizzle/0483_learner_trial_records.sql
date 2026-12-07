-- DB-04 (DV8, DV9, CC8, CC10; audit TM6, PS2, PS4): one row per trial, in the
-- shape of the TrialRecord contract
-- (packages/aivo-intelligence-contracts/src/learner-support.ts).
--
-- Rules the database holds, so no writer can skip them:
--   * prompt level, response, setting and source are the contract's closed
--     lists;
--   * `evidence_kind` is computed by the database exactly as the contract's
--     `trialEvidenceKind` does: an adult observation is `observational`, a
--     learner response with any prompt is `prompt_level`, and only an
--     unprompted learner response is `accuracy`. A reader that wants an
--     accuracy figure filters on it and cannot count prompted or observed
--     trials by mistake;
--   * records are append-only. A correction is a new row whose `corrects_id`
--     names the trial it replaces, for the same learner, session and trial
--     index; a trial is corrected at most once (correct the correction to
--     change it again). The current trials are the rows no other row
--     corrects;
--   * the same trial (learner, session, source, trial index) is stored once,
--     so a retried write cannot double-count;
--   * the learner is in the row's tenant.
--
-- Trials tied to IEP goals are progress-monitoring records. The learner
-- foreign key has no ON DELETE action, like sped_goal_observations: whether
-- and how long they are kept after a deletion request is a records decision,
-- so they never vanish with a learner row. Tenant-scoped with FORCE ROW
-- LEVEL SECURITY and the privacy-erasure fence.
--
-- plan_id, goal_id, objective_id and task_analysis_step_id carry no foreign
-- key: the IEP tables are versioned in iep-svc, and task analysis steps
-- arrive with DB-05.
CREATE TABLE IF NOT EXISTS "learner_trial_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "session_id" varchar(160) NOT NULL,
  "activity_id" varchar(160),
  "plan_id" uuid,
  "goal_id" uuid,
  "objective_id" uuid,
  "skill_id" varchar(160),
  "task_analysis_step_id" uuid,
  "trial_index" integer NOT NULL,
  "prompt_level" varchar(20) NOT NULL,
  "response" varchar(16) NOT NULL,
  "latency_ms" integer,
  "setting" varchar(12) NOT NULL,
  "source" varchar(20) NOT NULL,
  "recorder_role" varchar(40) NOT NULL,
  "recorded_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "recorded_at" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "corrects_id" uuid,
  "evidence_kind" varchar(16) GENERATED ALWAYS AS (
    CASE
      WHEN "source" = 'adult_observation' THEN 'observational'
      WHEN "prompt_level" = 'independent' THEN 'accuracy'
      ELSE 'prompt_level'
    END
  ) STORED,
  CONSTRAINT "chk_learner_trial_records_prompt_level" CHECK ("prompt_level" IN (
    'independent', 'gestural', 'verbal', 'visual', 'model', 'partial_physical', 'full_physical'
  )),
  CONSTRAINT "chk_learner_trial_records_response" CHECK ("response" IN (
    'correct', 'incorrect', 'no_response', 'approximation', 'engaged', 'refused'
  )),
  CONSTRAINT "chk_learner_trial_records_setting" CHECK ("setting" IN ('school', 'home', 'clinic', 'community', 'virtual')),
  CONSTRAINT "chk_learner_trial_records_source" CHECK ("source" IN ('learner_response', 'adult_observation')),
  CONSTRAINT "chk_learner_trial_records_trial_index" CHECK ("trial_index" >= 0),
  CONSTRAINT "chk_learner_trial_records_latency" CHECK ("latency_ms" IS NULL OR "latency_ms" >= 0),
  CONSTRAINT "chk_learner_trial_records_session" CHECK (length(btrim("session_id")) > 0),
  CONSTRAINT "chk_learner_trial_records_recorder_role" CHECK (length(btrim("recorder_role")) > 0),
  CONSTRAINT "chk_learner_trial_records_not_self" CHECK ("corrects_id" IS NULL OR "corrects_id" <> "id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_trial_records_scope_uidx"
  ON "learner_trial_records" ("id", "tenant_id", "learner_id");
--> statement-breakpoint
ALTER TABLE "learner_trial_records" DROP CONSTRAINT IF EXISTS "learner_trial_records_corrects_fk";
--> statement-breakpoint
ALTER TABLE "learner_trial_records" ADD CONSTRAINT "learner_trial_records_corrects_fk"
  FOREIGN KEY ("corrects_id", "tenant_id", "learner_id")
  REFERENCES "learner_trial_records" ("id", "tenant_id", "learner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_trial_records_corrects_uidx"
  ON "learner_trial_records" ("corrects_id") WHERE "corrects_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_trial_records_trial_uidx"
  ON "learner_trial_records" ("tenant_id", "learner_id", "session_id", "source", "trial_index")
  WHERE "corrects_id" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_trial_records_goal_idx"
  ON "learner_trial_records" ("tenant_id", "learner_id", "goal_id", "recorded_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_trial_records_skill_idx"
  ON "learner_trial_records" ("tenant_id", "learner_id", "skill_id", "recorded_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_learner_trial_record_insert()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  original record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'learner_trial_record_scope: the learner is not in this tenant'
      USING ERRCODE = '23503';
  END IF;
  IF NEW."corrects_id" IS NOT NULL THEN
    SELECT t."session_id", t."trial_index", t."source" INTO original
      FROM public.learner_trial_records t
     WHERE t."id" = NEW."corrects_id" AND t."tenant_id" = NEW."tenant_id" AND t."learner_id" = NEW."learner_id";
    IF FOUND AND (original."session_id" <> NEW."session_id" OR original."trial_index" <> NEW."trial_index"
                  OR original."source" <> NEW."source") THEN
      RAISE EXCEPTION 'learner_trial_record_correction: a correction keeps the session, trial index and source of the trial it corrects'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_trial_records_insert" ON "learner_trial_records";
--> statement-breakpoint
CREATE TRIGGER "learner_trial_records_insert"
  BEFORE INSERT ON "learner_trial_records"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_learner_trial_record_insert();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_learner_trial_record_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learner_trial_record_append_only: a trial is not edited; record a correction with corrects_id'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_trial_records_append_only" ON "learner_trial_records";
--> statement-breakpoint
CREATE TRIGGER "learner_trial_records_append_only"
  BEFORE UPDATE ON "learner_trial_records"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_learner_trial_record_append_only();
--> statement-breakpoint
ALTER TABLE "learner_trial_records" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "learner_trial_records" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_trial_records_tenant" ON "learner_trial_records";
--> statement-breakpoint
CREATE POLICY "learner_trial_records_tenant" ON "learner_trial_records"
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
     WHERE n.nspname = 'public' AND r.relname = 'learner_trial_records' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.learner_trial_records
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
