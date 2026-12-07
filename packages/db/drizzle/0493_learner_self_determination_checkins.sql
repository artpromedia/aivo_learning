-- DB-20 (DV11; audit TM8): a learner's own self-determination check-ins.
--
-- A learner aged 14 or over answers a short check-in about their goals,
-- choices and supports. family-svc writes it for the learner (and enforces
-- the age); the IEP team reads only the check-ins the learner shared.
--
--   answers           a non-empty JSON array of {item, response}. `item` is
--                     a key from the closed item list that iep-contracts
--                     owns (lower case letters, digits, `_`, `.`, `-`);
--                     `response` is the learner's answer as a string of at
--                     most 500 characters. No other keys.
--   shared_with_team  false by default. The learner may share or unshare a
--                     check-in later; nothing else about it changes.
--
-- The database holds: the learner is in the tenant; a check-in's answers,
-- learner, tenant and time are fixed once written; the row goes with the
-- learner (ON DELETE CASCADE) and with privacy erasure. A response can be
-- the learner's own words, so it never goes into a notification body.
CREATE TABLE IF NOT EXISTS "learner_self_determination_checkins" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "checked_in_at" timestamptz NOT NULL DEFAULT now(),
  "answers" jsonb NOT NULL,
  "shared_with_team" boolean NOT NULL DEFAULT false,
  CONSTRAINT "chk_learner_self_determination_checkins_answers" CHECK (
    CASE WHEN jsonb_typeof("answers") = 'array' THEN jsonb_array_length("answers") > 0 ELSE false END
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_self_determination_checkins_learner_idx"
  ON "learner_self_determination_checkins" ("tenant_id", "learner_id", "checked_in_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_self_determination_checkins_shared_idx"
  ON "learner_self_determination_checkins" ("tenant_id", "learner_id", "checked_in_at" DESC)
  WHERE "shared_with_team";
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_learner_self_determination_checkin_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  answer jsonb;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - 'shared_with_team') <> (to_jsonb(OLD) - 'shared_with_team') THEN
      RAISE EXCEPTION 'learner_self_determination_checkin_fixed: a check-in is not edited; only whether it is shared with the team changes'
        USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'learner_self_determination_checkin_scope: the learner is not in this tenant'
      USING ERRCODE = '23503';
  END IF;
  IF jsonb_typeof(NEW."answers") = 'array' THEN
    FOR answer IN SELECT value FROM jsonb_array_elements(NEW."answers") LOOP
      IF jsonb_typeof(answer) <> 'object'
         OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(answer) AS k) <> ARRAY['item', 'response']
         OR jsonb_typeof(answer -> 'item') <> 'string'
         OR jsonb_typeof(answer -> 'response') <> 'string'
         OR (answer ->> 'item') !~ '^[a-z0-9][a-z0-9_.-]{0,79}$'
         OR length(btrim(answer ->> 'response')) = 0
         OR length(answer ->> 'response') > 500 THEN
        RAISE EXCEPTION 'learner_self_determination_checkin_answers: each answer is {item, response}: an item key and a non-empty response of at most 500 characters'
          USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_self_determination_checkins_guard" ON "learner_self_determination_checkins";
--> statement-breakpoint
CREATE TRIGGER "learner_self_determination_checkins_guard"
  BEFORE INSERT OR UPDATE ON "learner_self_determination_checkins"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_learner_self_determination_checkin_guard();
--> statement-breakpoint
ALTER TABLE "learner_self_determination_checkins" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "learner_self_determination_checkins" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_self_determination_checkins_tenant" ON "learner_self_determination_checkins";
--> statement-breakpoint
CREATE POLICY "learner_self_determination_checkins_tenant" ON "learner_self_determination_checkins"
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
     WHERE n.nspname = 'public' AND r.relname = 'learner_self_determination_checkins' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.learner_self_determination_checkins
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
