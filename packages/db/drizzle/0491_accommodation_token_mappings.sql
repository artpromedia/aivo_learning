-- DB-10 (DV7; audit TM3, TM9; decisions D8, D9): one accommodation pipeline.
--
--   accommodation_token_mappings  rules that map an accommodation's wording
--                                 (IEP, 504 or parent) to a support token,
--                                 shared by every tenant;
--   learners.parent_accommodations a parent's accommodations for a learner
--                                 with no school plan (D9), after mapping;
--   sped_accommodation_unmapped   wording no rule maps, listed to the case
--                                 manager or parent and never dropped.
--
-- A mapping rule decides which support a learner gets, so it is a
-- vocabulary under D5: it is stored inactive and becomes active only once a
-- named person has signed it. The database holds:
--   * `support_token` is one of the contract's SUPPORT_TOKENS, `match` is
--     normalized_exact, normalized_prefix or keyword, the pattern is already
--     normalized (lower case, single spaces, trimmed) and `params` is an
--     object;
--   * `reviewed_by` and `reviewed_at` are set together; only a signed rule
--     can be active; a signed rule's wording, match, token, params and locale
--     never change and it is never deleted (deactivate it, or add a new rule);
--   * one rule per locale, match, pattern and token.
-- This migration seeds no rule: none has been signed. iep-svc's in-code map
-- (services/iep-svc/src/lib/accommodation-tokens.ts) is the seed to load as
-- inactive rows for review.
--
-- `sped_accommodation_unmapped`: the learner is in the tenant; a parent's
-- item has no plan and an IEP or 504 item has one; one open item per learner,
-- plan, source and wording (case-insensitive), so a recompute does not list
-- it twice; once resolved it stays resolved. The rows are derived from plan
-- text, so they go with the learner row (ON DELETE CASCADE).
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "parent_accommodations" jsonb;
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_parent_accommodations";
--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "chk_learners_parent_accommodations" CHECK (
  "parent_accommodations" IS NULL OR COALESCE(jsonb_typeof("parent_accommodations") = 'array', false)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "accommodation_token_mappings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "pattern" text NOT NULL,
  "match" varchar(20) NOT NULL,
  "support_token" varchar(60) NOT NULL,
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "locale" varchar(16) NOT NULL DEFAULT 'en',
  "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "reviewed_by" uuid REFERENCES "users"("id"),
  "reviewed_at" timestamptz,
  "active" boolean NOT NULL DEFAULT false,
  CONSTRAINT "chk_accommodation_token_mappings_match" CHECK ("match" IN ('normalized_exact', 'normalized_prefix', 'keyword')),
  CONSTRAINT "chk_accommodation_token_mappings_token" CHECK ("support_token" IN (
    'read_aloud', 'extended_time', 'captions', 'audio_description', 'large_text', 'high_contrast',
    'reduced_motion', 'chunking', 'simplified_language', 'visual_supports', 'reduced_choices', 'breaks',
    'switch_access', 'aac', 'keyboard_input', 'speech_to_text', 'scribe', 'alternative_response',
    'calculator', 'manipulatives', 'graphic_organizer', 'dyslexia_font', 'low_stimulation', 'visual_timer',
    'movement_breaks', 'confirm_before_submit', 'speech_optional', 'fluency_support',
    'speech_intelligibility_support', 'first_then', 'transition_warnings', 'visual_schedule',
    'declarative_language', 'literal_language', 'haptic_cues', 'cvi_presentation', 'screen_reader'
  )),
  CONSTRAINT "chk_accommodation_token_mappings_pattern" CHECK (
    length("pattern") > 0 AND "pattern" = lower("pattern")
    AND "pattern" = btrim(regexp_replace("pattern", '\s+', ' ', 'g'))
  ),
  CONSTRAINT "chk_accommodation_token_mappings_params" CHECK (COALESCE(jsonb_typeof("params") = 'object', false)),
  CONSTRAINT "chk_accommodation_token_mappings_locale" CHECK ("locale" ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  CONSTRAINT "chk_accommodation_token_mappings_review_set_together" CHECK (("reviewed_by" IS NULL) = ("reviewed_at" IS NULL)),
  CONSTRAINT "chk_accommodation_token_mappings_active_signed" CHECK (NOT "active" OR "reviewed_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "accommodation_token_mappings_rule_uidx"
  ON "accommodation_token_mappings" ("locale", "match", "pattern", "support_token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "accommodation_token_mappings_active_idx"
  ON "accommodation_token_mappings" ("locale", "match") WHERE "active";
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_accommodation_token_mapping_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."reviewed_at" IS NOT NULL THEN
      RAISE EXCEPTION 'accommodation_token_mapping_signed: a signed rule is kept; deactivate it instead'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id" OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
     OR (NEW."created_by" IS DISTINCT FROM OLD."created_by" AND NEW."created_by" IS NOT NULL) THEN
    RAISE EXCEPTION 'accommodation_token_mapping_identity: id and creation are fixed'
      USING ERRCODE = '23514';
  END IF;
  IF OLD."reviewed_at" IS NOT NULL AND (
       NEW."pattern" IS DISTINCT FROM OLD."pattern" OR NEW."match" IS DISTINCT FROM OLD."match"
       OR NEW."support_token" IS DISTINCT FROM OLD."support_token" OR NEW."params" IS DISTINCT FROM OLD."params"
       OR NEW."locale" IS DISTINCT FROM OLD."locale"
       OR NEW."reviewed_by" IS DISTINCT FROM OLD."reviewed_by" OR NEW."reviewed_at" IS DISTINCT FROM OLD."reviewed_at") THEN
    RAISE EXCEPTION 'accommodation_token_mapping_signed: a signed rule is not edited; add a new rule for review'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "accommodation_token_mappings_guard" ON "accommodation_token_mappings";
--> statement-breakpoint
CREATE TRIGGER "accommodation_token_mappings_guard"
  BEFORE UPDATE OR DELETE ON "accommodation_token_mappings"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_accommodation_token_mapping_guard();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_accommodation_unmapped" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "plan_id" uuid,
  "text" text NOT NULL,
  "source" varchar(16) NOT NULL,
  "listed_to" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "resolved_at" timestamptz,
  CONSTRAINT "chk_sped_accommodation_unmapped_source" CHECK ("source" IN ('iep', 'section_504', 'parent')),
  CONSTRAINT "chk_sped_accommodation_unmapped_plan" CHECK (("source" = 'parent') = ("plan_id" IS NULL)),
  CONSTRAINT "chk_sped_accommodation_unmapped_text" CHECK (length(btrim("text")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_accommodation_unmapped_open_uidx"
  ON "sped_accommodation_unmapped" (
    "learner_id", COALESCE("plan_id", '00000000-0000-0000-0000-000000000000'::uuid), "source", lower(btrim("text"))
  ) WHERE "resolved_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_accommodation_unmapped_listed_idx"
  ON "sped_accommodation_unmapped" ("tenant_id", "listed_to") WHERE "resolved_at" IS NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_sped_accommodation_unmapped_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
    ) THEN
      RAISE EXCEPTION 'sped_accommodation_unmapped_scope: the learner is not in this tenant'
        USING ERRCODE = '23503';
    END IF;
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - 'resolved_at' - 'listed_to') <> (to_jsonb(OLD) - 'resolved_at' - 'listed_to')
     OR (OLD."resolved_at" IS NOT NULL AND NEW."resolved_at" IS DISTINCT FROM OLD."resolved_at") THEN
    RAISE EXCEPTION 'sped_accommodation_unmapped_fixed: an item''s wording, source and plan are fixed, and a resolved item stays resolved'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_accommodation_unmapped_guard" ON "sped_accommodation_unmapped";
--> statement-breakpoint
CREATE TRIGGER "sped_accommodation_unmapped_guard"
  BEFORE INSERT OR UPDATE ON "sped_accommodation_unmapped"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_sped_accommodation_unmapped_guard();
--> statement-breakpoint
ALTER TABLE "sped_accommodation_unmapped" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sped_accommodation_unmapped" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_accommodation_unmapped_tenant" ON "sped_accommodation_unmapped";
--> statement-breakpoint
CREATE POLICY "sped_accommodation_unmapped_tenant" ON "sped_accommodation_unmapped"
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
     WHERE n.nspname = 'public' AND r.relname = 'sped_accommodation_unmapped' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.sped_accommodation_unmapped
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
