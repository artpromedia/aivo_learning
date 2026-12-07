-- ============================================================================
-- DOWN migration for journaled migration 0500_safety_record_custody_and_events
-- Reverses: drizzle/0500_safety_record_custody_and_events.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Stops if any safety record carries a services-ended or account-closed date,
-- or a destruction record names a school: those can't be recovered. Dropping
-- `school_id` loses which school created each record, and the 0498 destruction
-- function it restores accepts a records officer from anywhere in the tenant.
-- ============================================================================
DO $$
DECLARE dated bigint := 0; destroyed bigint := 0;
BEGIN
  SELECT count(*) INTO dated FROM public.learner_adult_alerts
   WHERE "services_ended_at" IS NOT NULL OR "account_closed_at" IS NOT NULL;
  SELECT count(*) INTO destroyed FROM public.safety_record_destructions WHERE "school_id" IS NOT NULL;
  IF dated > 0 OR destroyed > 0 THEN
    RAISE EXCEPTION '0500 down: % safety records carry an event date and % destruction records name a school; they would be lost', dated, destroyed;
  END IF;
END $$;
--> statement-breakpoint
-- The 0498 destruction function.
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
-- The 0498 immutability rule.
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
REVOKE ALL ON FUNCTION public.aivo_destroy_safety_alert(uuid, text, uuid, text) FROM PUBLIC;
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_account_closed(uuid);
--> statement-breakpoint
DROP TRIGGER IF EXISTS "classroom_enrollments_safety_attendance" ON "classroom_enrollments";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learners_safety_attendance" ON "learners";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_attendance_from_enrollment();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_attendance_from_learner();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_school_attendance_sync(uuid, uuid);
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_place" ON "learner_adult_alerts";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_adult_alert_place();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_event_writer();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_attends_school(uuid, uuid, uuid);
--> statement-breakpoint
ALTER TABLE "safety_record_destructions" DROP COLUMN IF EXISTS "school_id";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_event_dates";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_custody_context";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_adult_alerts_school_idx";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "learner_adult_alerts_school_fk";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "account_closed_at";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "services_ended_at";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "school_id";
