-- CC17 (D14 as amended 2026-12-06): safety records are kept, read and
-- destroyed under the law where the child is served, from the cited rule
-- table in @aivo/aivo-intelligence-contracts (`SAFETY_RECORD_RETENTION_RULES`,
-- `resolveSafetyRetention`). This migration gives the database what it needs
-- to hold that decision and enforce the parts that must never slip:
--
-- 1. learner_adult_alerts gains the place and the retention decision:
--    `jurisdiction` (ISO 3166-1 "US" or 3166-2 "US-IA"), `service_context`
--    (school or family) and `served_under_idea`, each set once by the writer
--    (null = unknown, which the resolver treats as unruled); and
--    `retention_rule_ids`, `retention_resolved_at`, `keep_until` and
--    `delete_due_at`, which the retention job may recompute when a rule is
--    checked or changes. Every other column stays immutable. An abuse
--    disclosure never carries `delete_due_at`: it is never destroyed on a timer.
-- 2. school_safeguarding_contacts.role gains `records_officer`: the official
--    responsible for the confidentiality of the records (34 CFR 300.623),
--    who instructs a school record's destruction.
-- 3. safety_record_destructions: one row per destroyed safety record, kept so
--    a destruction can be shown to have happened and under what basis. It holds
--    no identifier of the child: no learner id and none of the child's words.
-- 4. aivo_destroy_safety_alert() is the only way a `safety_concern` alert is
--    removed by a runtime role. It refuses before `keep_until`; on a custodian
--    instruction it needs the school's named records officer (or AIVO's safety
--    moderator for a family learner); on a retention rule it needs a due date,
--    and never applies to an abuse disclosure. It writes the destruction row,
--    then deletes the alert, and with it the recipients, the excerpt and the
--    excerpt read log (34 CFR 300.611(a): destruction removes the identifiers).
--    A BEFORE DELETE guard refuses any other removal of a safety alert or its
--    recipients by a role other than this function's owner.
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "jurisdiction" varchar(8);
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "service_context" varchar(8);
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "served_under_idea" boolean;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "retention_rule_ids" jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "retention_resolved_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "keep_until" timestamptz;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "delete_due_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_jurisdiction";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "chk_learner_adult_alerts_jurisdiction"
  CHECK ("jurisdiction" IS NULL OR "jurisdiction" ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$');
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_service_context";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "chk_learner_adult_alerts_service_context"
  CHECK ("service_context" IS NULL OR "service_context" IN ('school', 'family'));
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_retention_rule_ids";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "chk_learner_adult_alerts_retention_rule_ids"
  CHECK (jsonb_typeof("retention_rule_ids") = 'array');
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_retention_dates";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "chk_learner_adult_alerts_retention_dates" CHECK (
  ("keep_until" IS NULL OR "delete_due_at" IS NULL OR "keep_until" <= "delete_due_at")
  AND ("delete_due_at" IS NULL OR jsonb_array_length("retention_rule_ids") > 0)
);
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_abuse_not_timed";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "chk_learner_adult_alerts_abuse_not_timed"
  CHECK ("safety_category" IS DISTINCT FROM 'abuse_disclosure' OR "delete_due_at" IS NULL);
--> statement-breakpoint
-- An alert is still never edited, except that the writer sets the place once
-- and the retention job records its decision.
CREATE OR REPLACE FUNCTION public.aivo_adult_alert_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."tenant_id" IS DISTINCT FROM OLD."tenant_id"
     OR NEW."learner_id" IS DISTINCT FROM OLD."learner_id"
     OR NEW."request_key" IS DISTINCT FROM OLD."request_key"
     OR NEW."reason" IS DISTINCT FROM OLD."reason"
     OR NEW."urgency" IS DISTINCT FROM OLD."urgency"
     OR NEW."context" IS DISTINCT FROM OLD."context"
     OR NEW."safety_category" IS DISTINCT FROM OLD."safety_category"
     OR NEW."source_service" IS DISTINCT FROM OLD."source_service"
     OR NEW."raised_at" IS DISTINCT FROM OLD."raised_at" THEN
    RAISE EXCEPTION 'adult_alert_immutable: an adult alert is not edited; raise a new one'
      USING ERRCODE = '23514';
  END IF;
  IF (OLD."jurisdiction" IS NOT NULL AND NEW."jurisdiction" IS DISTINCT FROM OLD."jurisdiction")
     OR (OLD."service_context" IS NOT NULL AND NEW."service_context" IS DISTINCT FROM OLD."service_context")
     OR (OLD."served_under_idea" IS NOT NULL AND NEW."served_under_idea" IS DISTINCT FROM OLD."served_under_idea") THEN
    RAISE EXCEPTION 'adult_alert_place_fixed: an alert''s place and service context are set once'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
ALTER TABLE "school_safeguarding_contacts" DROP CONSTRAINT IF EXISTS "chk_school_safeguarding_contacts_role";
--> statement-breakpoint
ALTER TABLE "school_safeguarding_contacts" ADD CONSTRAINT "chk_school_safeguarding_contacts_role"
  CHECK ("role" IN ('designated_reporter', 'counselor', 'school_nurse', 'records_officer'));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "safety_record_destructions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  -- The destroyed alert's id. No foreign key: the alert is gone.
  "alert_id" uuid NOT NULL,
  "safety_category" varchar(24),
  "service_context" varchar(8),
  "jurisdiction" varchar(8),
  "basis" varchar(24) NOT NULL,
  "retention_rule_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Who instructed it. No foreign key: the record outlives the account.
  "instructed_by" uuid,
  "instruction_role" varchar(24),
  "destroyed_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_safety_record_destructions_basis" CHECK ("basis" IN ('custodian_instruction', 'retention_rule')),
  CONSTRAINT "chk_safety_record_destructions_instruction" CHECK (
    ("basis" = 'custodian_instruction') = ("instructed_by" IS NOT NULL)
    AND ("instructed_by" IS NULL) = ("instruction_role" IS NULL)
    AND ("instruction_role" IS NULL OR "instruction_role" IN ('records_officer', 'safety_moderator'))
  ),
  CONSTRAINT "chk_safety_record_destructions_rule" CHECK (
    jsonb_typeof("retention_rule_ids") = 'array'
    AND ("basis" <> 'retention_rule' OR (
      jsonb_array_length("retention_rule_ids") > 0
      AND "safety_category" IS DISTINCT FROM 'abuse_disclosure'
    ))
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "safety_record_destructions_alert_uidx"
  ON "safety_record_destructions" ("tenant_id", "alert_id");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_safety_record_destruction_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'safety_record_destruction_immutable: the destruction record is append-only'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_record_destructions_immutable" ON "safety_record_destructions";
--> statement-breakpoint
CREATE TRIGGER "safety_record_destructions_immutable"
  BEFORE UPDATE ON "safety_record_destructions"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_record_destruction_immutable();
--> statement-breakpoint
ALTER TABLE "safety_record_destructions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "safety_record_destructions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_record_destructions_tenant" ON "safety_record_destructions";
--> statement-breakpoint
CREATE POLICY "safety_record_destructions_tenant" ON "safety_record_destructions"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- The only way a runtime role removes a safety record.
CREATE OR REPLACE FUNCTION public.aivo_destroy_safety_alert(
  p_alert_id uuid,
  p_basis text,
  p_instructed_by uuid,
  p_instruction_role text
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ctx uuid := nullif(current_setting('app.tenant_id', true), '')::uuid;
  a public.learner_adult_alerts%ROWTYPE;
  destruction_id uuid;
BEGIN
  IF ctx IS NULL THEN
    RAISE EXCEPTION 'safety_destruction_no_tenant: set app.tenant_id to the alert''s tenant'
      USING ERRCODE = '42501';
  END IF;
  IF p_basis IS NULL OR p_basis NOT IN ('custodian_instruction', 'retention_rule') THEN
    RAISE EXCEPTION 'safety_destruction_basis: the basis is custodian_instruction or retention_rule'
      USING ERRCODE = '22023';
  END IF;
  SELECT * INTO a FROM public.learner_adult_alerts x
   WHERE x."id" = p_alert_id AND x."tenant_id" = ctx
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'safety_destruction_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF a."reason" <> 'safety_concern' THEN
    RAISE EXCEPTION 'safety_destruction_not_safety_record: only a safety_concern alert is destroyed here'
      USING ERRCODE = '22023';
  END IF;
  IF a."keep_until" IS NOT NULL AND a."keep_until" > now() THEN
    RAISE EXCEPTION 'safety_destruction_before_keep_until: the law where the child is served requires keeping it until %', a."keep_until"
      USING ERRCODE = '23514';
  END IF;

  IF p_basis = 'custodian_instruction' THEN
    IF p_instructed_by IS NULL OR p_instruction_role IS NULL THEN
      RAISE EXCEPTION 'safety_destruction_instruction: a custodian instruction names who instructed it and their role'
        USING ERRCODE = '22023';
    END IF;
    IF a."service_context" IS NULL THEN
      RAISE EXCEPTION 'safety_destruction_context_unknown: record the alert''s service context first'
        USING ERRCODE = '23514';
    END IF;
    IF a."service_context" = 'school' THEN
      IF p_instruction_role <> 'records_officer' OR NOT EXISTS (
        SELECT 1 FROM public.school_safeguarding_contacts c
         WHERE c."tenant_id" = ctx AND c."user_id" = p_instructed_by
           AND c."role" = 'records_officer' AND c."revoked_at" IS NULL
      ) THEN
        RAISE EXCEPTION 'safety_destruction_not_custodian: a school record is destroyed on the instruction of the school''s named records officer'
          USING ERRCODE = '42501';
      END IF;
    ELSIF p_instruction_role <> 'safety_moderator' THEN
      RAISE EXCEPTION 'safety_destruction_not_custodian: a family record is destroyed on the instruction of AIVO''s safety moderator'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    IF p_instructed_by IS NOT NULL OR p_instruction_role IS NOT NULL THEN
      RAISE EXCEPTION 'safety_destruction_instruction: a retention-rule destruction names no instructing person'
        USING ERRCODE = '22023';
    END IF;
    IF a."safety_category" = 'abuse_disclosure' THEN
      RAISE EXCEPTION 'safety_destruction_abuse_needs_custodian: an abuse disclosure is destroyed only on the custodian''s instruction (D14)'
        USING ERRCODE = '23514';
    END IF;
    IF a."delete_due_at" IS NULL OR a."delete_due_at" > now() THEN
      RAISE EXCEPTION 'safety_destruction_not_due: no checked rule has made this record due'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  INSERT INTO public.safety_record_destructions
    ("tenant_id", "alert_id", "safety_category", "service_context", "jurisdiction", "basis",
     "retention_rule_ids", "instructed_by", "instruction_role")
  VALUES
    (a."tenant_id", a."id", a."safety_category", a."service_context", a."jurisdiction", p_basis,
     a."retention_rule_ids", p_instructed_by, p_instruction_role)
  RETURNING "id" INTO destruction_id;

  DELETE FROM public.learner_adult_alerts x WHERE x."id" = a."id" AND x."tenant_id" = a."tenant_id";
  RETURN destruction_id;
END $$;
--> statement-breakpoint
-- No one but the destruction function's owner removes a safety record or its
-- recipients. Other alerts (a break, too loud) still go with their learner.
CREATE OR REPLACE FUNCTION public.aivo_safety_record_delete_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  owner_name name;
  is_safety boolean;
BEGIN
  IF TG_TABLE_NAME = 'learner_adult_alerts' THEN
    is_safety := OLD."reason" = 'safety_concern';
  ELSE
    SELECT a."reason" = 'safety_concern' INTO is_safety
      FROM public.learner_adult_alerts a WHERE a."id" = OLD."alert_id";
  END IF;
  IF NOT coalesce(is_safety, false) THEN
    RETURN OLD;
  END IF;
  SELECT pg_get_userbyid(p.proowner) INTO owner_name
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'aivo_destroy_safety_alert';
  IF owner_name IS NULL OR current_user <> owner_name THEN
    RAISE EXCEPTION 'safety_record_kept: a safety record is removed only through aivo_destroy_safety_alert (D14)'
      USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_safety_delete_guard" ON "learner_adult_alerts";
--> statement-breakpoint
CREATE TRIGGER "learner_adult_alerts_safety_delete_guard"
  BEFORE DELETE ON "learner_adult_alerts"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_record_delete_guard();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alert_recipients_safety_delete_guard" ON "learner_adult_alert_recipients";
--> statement-breakpoint
CREATE TRIGGER "learner_adult_alert_recipients_safety_delete_guard"
  BEFORE DELETE ON "learner_adult_alert_recipients"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_record_delete_guard();
--> statement-breakpoint
-- Privileges. The runtime roles read the destruction record and call the
-- function; neither writes the record directly.
REVOKE ALL ON "safety_record_destructions" FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_destroy_safety_alert(uuid, text, uuid, text) FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON public.safety_record_destructions FROM %I', r);
      EXECUTE format('GRANT SELECT ON public.safety_record_destructions TO %I', r);
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.aivo_destroy_safety_alert(uuid, text, uuid, text) TO %I', r);
    END IF;
  END LOOP;
END $$;
