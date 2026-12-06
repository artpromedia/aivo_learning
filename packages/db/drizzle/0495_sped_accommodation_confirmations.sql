-- DB-19 part 2 (DV7; audit TM3, TM9; decisions D8, D9 and D5 as amended
-- 2026-12-06): an adult confirms each mapped accommodation for a learner
-- before it changes that learner's lessons.
--
-- An agent proposes a support token for an accommodation's wording (a rule
-- in accommodation_token_mappings, released under 0494). Amended D5 keeps a
-- person in the loop per learner: the case manager confirms or declines the
-- proposal on the IEP screen for an IEP or 504 item, and the parent for a
-- parent's own item (D9). Lessons apply a token only while a live
-- `confirmed` row exists for that learner, plan, wording and token.
--
-- The database holds:
--   * the learner is in the tenant; an IEP or 504 item names the learner's
--     plan of that type, and a parent's item has no plan;
--   * the case manager decides an IEP or 504 item and the parent decides a
--     parent's item (`decided_role`); `decided_by` names the adult when
--     the row is written (it becomes null only if that user is deleted);
--   * `mapping_id`, when set, is an active rule with the same token; it is
--     null when the adult chose the token for wording no rule covers;
--   * one live decision per learner, plan, source, wording
--     (case-insensitive) and token. A decision is never edited: a new one
--     supersedes it, and `superseded_at` is set once;
--   * the rows go with the learner (ON DELETE CASCADE) and privacy erasure.
CREATE TABLE IF NOT EXISTS "sped_accommodation_confirmations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "plan_id" uuid REFERENCES "sped_iep_plans"("id"),
  "source" varchar(16) NOT NULL,
  "accommodation_text" text NOT NULL,
  "mapping_id" uuid REFERENCES "accommodation_token_mappings"("id"),
  "support_token" varchar(60) NOT NULL,
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "decision" varchar(12) NOT NULL,
  "decided_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "decided_role" varchar(20) NOT NULL,
  "decided_at" timestamptz NOT NULL DEFAULT now(),
  "superseded_at" timestamptz,
  CONSTRAINT "chk_sped_accommodation_confirmations_source" CHECK ("source" IN ('iep', 'section_504', 'parent')),
  CONSTRAINT "chk_sped_accommodation_confirmations_plan" CHECK (("source" = 'parent') = ("plan_id" IS NULL)),
  CONSTRAINT "chk_sped_accommodation_confirmations_role" CHECK (
    "decided_role" IN ('case_manager', 'parent') AND (("source" = 'parent') = ("decided_role" = 'parent'))
  ),
  CONSTRAINT "chk_sped_accommodation_confirmations_decision" CHECK ("decision" IN ('confirmed', 'declined')),
  CONSTRAINT "chk_sped_accommodation_confirmations_text" CHECK (length(btrim("accommodation_text")) > 0),
  CONSTRAINT "chk_sped_accommodation_confirmations_params" CHECK (COALESCE(jsonb_typeof("params") = 'object', false)),
  CONSTRAINT "chk_sped_accommodation_confirmations_superseded" CHECK ("superseded_at" IS NULL OR "superseded_at" >= "decided_at"),
  CONSTRAINT "chk_sped_accommodation_confirmations_token" CHECK ("support_token" IN (
    'read_aloud', 'extended_time', 'captions', 'audio_description', 'large_text', 'high_contrast',
    'reduced_motion', 'chunking', 'simplified_language', 'visual_supports', 'reduced_choices', 'breaks',
    'switch_access', 'aac', 'keyboard_input', 'speech_to_text', 'scribe', 'alternative_response',
    'calculator', 'manipulatives', 'graphic_organizer', 'dyslexia_font', 'low_stimulation', 'visual_timer',
    'movement_breaks', 'confirm_before_submit', 'speech_optional', 'fluency_support',
    'speech_intelligibility_support', 'first_then', 'transition_warnings', 'visual_schedule',
    'declarative_language', 'literal_language', 'haptic_cues', 'cvi_presentation', 'screen_reader'
  ))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_accommodation_confirmations_live_uidx"
  ON "sped_accommodation_confirmations" (
    "learner_id", COALESCE("plan_id", '00000000-0000-0000-0000-000000000000'::uuid), "source",
    lower(btrim("accommodation_text")), "support_token"
  ) WHERE "superseded_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_accommodation_confirmations_learner_idx"
  ON "sped_accommodation_confirmations" ("tenant_id", "learner_id") WHERE "superseded_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_accommodation_confirmations_mapping_idx"
  ON "sped_accommodation_confirmations" ("mapping_id") WHERE "mapping_id" IS NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_accommodation_confirmation_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  plan record;
  rule record;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - 'superseded_at' - 'decided_by') <> (to_jsonb(OLD) - 'superseded_at' - 'decided_by')
       OR (NEW."decided_by" IS DISTINCT FROM OLD."decided_by" AND NEW."decided_by" IS NOT NULL)
       OR (OLD."superseded_at" IS NOT NULL AND NEW."superseded_at" IS DISTINCT FROM OLD."superseded_at") THEN
      RAISE EXCEPTION 'sped_accommodation_confirmation_fixed: a decision is not edited; record a new one, which supersedes it'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'sped_accommodation_confirmation_scope: the learner is not in this tenant'
      USING ERRCODE = '23503';
  END IF;
  IF NEW."decided_by" IS NULL THEN
    RAISE EXCEPTION 'sped_accommodation_confirmation_decider: a decision names the adult who made it'
      USING ERRCODE = '23502';
  END IF;
  IF NEW."plan_id" IS NOT NULL THEN
    SELECT p."tenant_id", p."learner_id", p."plan_type" INTO plan FROM public.sped_iep_plans p WHERE p."id" = NEW."plan_id";
    IF FOUND AND (plan."tenant_id" <> NEW."tenant_id" OR plan."learner_id" <> NEW."learner_id") THEN
      RAISE EXCEPTION 'sped_accommodation_confirmation_plan_scope: the plan belongs to another learner or tenant'
        USING ERRCODE = '23503';
    END IF;
    IF FOUND AND plan."plan_type" <> NEW."source" THEN
      RAISE EXCEPTION 'sped_accommodation_confirmation_plan_type: a % item names a % plan', NEW."source", plan."plan_type"
        USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."mapping_id" IS NOT NULL THEN
    SELECT m."support_token", m."active" INTO rule FROM public.accommodation_token_mappings m WHERE m."id" = NEW."mapping_id";
    IF FOUND AND (NOT rule."active" OR rule."support_token" <> NEW."support_token") THEN
      RAISE EXCEPTION 'sped_accommodation_confirmation_mapping: the proposal must come from an active rule for the same token'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_accommodation_confirmations_guard" ON "sped_accommodation_confirmations";
--> statement-breakpoint
CREATE TRIGGER "sped_accommodation_confirmations_guard"
  BEFORE INSERT OR UPDATE ON "sped_accommodation_confirmations"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_accommodation_confirmation_guard();
--> statement-breakpoint
ALTER TABLE "sped_accommodation_confirmations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sped_accommodation_confirmations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_accommodation_confirmations_tenant" ON "sped_accommodation_confirmations";
--> statement-breakpoint
CREATE POLICY "sped_accommodation_confirmations_tenant" ON "sped_accommodation_confirmations"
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
     WHERE n.nspname = 'public' AND r.relname = 'sped_accommodation_confirmations' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.sped_accommodation_confirmations
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
