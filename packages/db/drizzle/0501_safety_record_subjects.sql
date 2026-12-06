-- ============================================================================
-- 0501 safety_record_subjects: a family's safety records outlive the child's
-- profile (CC17; D14 as amended 2026-12-06; the owner's answers of that day:
-- the 7 years "applies only to safety records", and a kept record keeps the
-- child's name and date of birth).
--
-- Erasing a family account deletes the learner row. The safety records must
-- stay (destroyed within 7 years of the account closing, by rule or on the
-- safety moderator's instruction), and everything else goes within the
-- published 30 days. Before this migration the alert's foreign key to
-- `learners` refused the delete and vetoed the whole erasure.
--
-- What changes:
-- 1. `learner_adult_alerts.learner_id` loses its foreign key. A trigger keeps
--    the same check on insert: the learner must exist in the alert's tenant.
-- 2. Deleting a learner:
--    - is refused (23503, as the foreign key did) while the learner has a
--      safety record that is not a family record with `account_closed_at`
--      set. A school record stays until the school decides; a record whose
--      context is unknown stays too;
--    - otherwise copies the child's name and date of birth into
--      `safety_record_subjects`, and removes the learner's other alerts, as
--      before. The safety records keep the old learner id.
-- 3. `safety_record_subjects` holds that name and date of birth, nothing
--    else, under forced row security. Runtime roles can only read it.
--    `aivo_destroy_safety_alert` removes the row with the learner's last
--    safety record.
-- 4. `aivo_safety_record_account_closed` also records a family context on
--    a safety record whose context is unknown, before dating it, when the
--    tenant is a family tenant and the learner attends no school there. In
--    any other tenant an unknown context stays unknown, and the record stays.
-- ============================================================================
CREATE TABLE IF NOT EXISTS "safety_record_subjects" (
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id"),
  "learner_id" uuid NOT NULL,
  "name" varchar(255) NOT NULL,
  "date_of_birth" date,
  "kept_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "safety_record_subjects_pkey" PRIMARY KEY ("tenant_id", "learner_id")
);
--> statement-breakpoint
ALTER TABLE "safety_record_subjects" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "safety_record_subjects" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_record_subjects_tenant" ON "safety_record_subjects";
--> statement-breakpoint
CREATE POLICY "safety_record_subjects_tenant" ON "safety_record_subjects"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_safety_record_subject_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'safety_record_subject_immutable: a kept subject is not edited'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_record_subjects_immutable" ON "safety_record_subjects";
--> statement-breakpoint
CREATE TRIGGER "safety_record_subjects_immutable"
  BEFORE UPDATE ON "safety_record_subjects"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_record_subject_immutable();
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "learner_adult_alerts_learner_id_fkey";
--> statement-breakpoint
-- The check the foreign key made on insert. Runs as its owner, so, like a
-- foreign key, it sees the learner whatever the writer's row security.
CREATE OR REPLACE FUNCTION public.aivo_adult_alert_learner_exists()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'adult_alert_learner_missing: no learner % in tenant %', NEW."learner_id", NEW."tenant_id"
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_learner_exists" ON "learner_adult_alerts";
--> statement-breakpoint
CREATE TRIGGER "learner_adult_alerts_learner_exists"
  BEFORE INSERT ON "learner_adult_alerts"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_adult_alert_learner_exists();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_learner_delete_safety_records()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  previous text := current_setting('app.tenant_id', true);
BEGIN
  PERFORM set_config('app.tenant_id', OLD."tenant_id"::text, true);
  IF EXISTS (
    SELECT 1 FROM public.learner_adult_alerts a
     WHERE a."tenant_id" = OLD."tenant_id" AND a."learner_id" = OLD."id" AND a."reason" = 'safety_concern'
       AND (a."service_context" IS DISTINCT FROM 'family' OR a."account_closed_at" IS NULL)
  ) THEN
    RAISE EXCEPTION 'safety_record_retained: learner_adult_alerts keeps a safety record for this learner that is not a closed family record'
      USING ERRCODE = '23503';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.learner_adult_alerts a
     WHERE a."tenant_id" = OLD."tenant_id" AND a."learner_id" = OLD."id" AND a."reason" = 'safety_concern'
  ) THEN
    INSERT INTO public.safety_record_subjects ("tenant_id", "learner_id", "name", "date_of_birth")
    VALUES (OLD."tenant_id", OLD."id", OLD."name", OLD."date_of_birth")
    ON CONFLICT ("tenant_id", "learner_id") DO NOTHING;
  END IF;
  DELETE FROM public.learner_adult_alerts a
   WHERE a."tenant_id" = OLD."tenant_id" AND a."learner_id" = OLD."id" AND a."reason" <> 'safety_concern';
  PERFORM set_config('app.tenant_id', coalesce(previous, ''), true);
  RETURN OLD;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learners_safety_records" ON "learners";
--> statement-breakpoint
CREATE TRIGGER "learners_safety_records"
  BEFORE DELETE ON "learners"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_learner_delete_safety_records();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_safety_record_account_closed(p_learner_id uuid)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ctx uuid := nullif(current_setting('app.tenant_id', true), '')::uuid;
  owner_id uuid;
  learner_school uuid;
  dated integer;
BEGIN
  IF ctx IS NULL THEN
    RAISE EXCEPTION 'safety_account_closed_no_tenant: set app.tenant_id to the learner''s tenant'
      USING ERRCODE = '42501';
  END IF;
  SELECT l."parent_id", l."school_id" INTO owner_id, learner_school FROM public.learners l
   WHERE l."id" = p_learner_id AND l."tenant_id" = ctx;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'safety_account_closed_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.account_deletion_requests r
     WHERE r."tenant_id" = ctx AND r."status" IN ('processing', 'completed')
       AND ((r."scope" = 'learner' AND r."learner_id" = p_learner_id)
         OR (r."scope" = 'account' AND owner_id IS NOT NULL AND r."user_id" = owner_id))
  ) THEN
    RAISE EXCEPTION 'safety_account_not_closed: no deletion request covering this learner is processing or completed'
      USING ERRCODE = '23514';
  END IF;
  IF learner_school IS NULL
     AND EXISTS (SELECT 1 FROM public.tenants t WHERE t."id" = ctx AND t."type" = 'B2C_FAMILY')
     AND NOT EXISTS (
    SELECT 1 FROM public.classroom_enrollments e
      JOIN public.classrooms c ON c."id" = e."classroom_id"
     WHERE e."learner_id" = p_learner_id AND c."tenant_id" = ctx AND e."removed_at" IS NULL
  ) THEN
    UPDATE public.learner_adult_alerts a
       SET "service_context" = 'family'
     WHERE a."tenant_id" = ctx AND a."learner_id" = p_learner_id
       AND a."reason" = 'safety_concern' AND a."service_context" IS NULL;
  END IF;
  UPDATE public.learner_adult_alerts a
     SET "account_closed_at" = now()
   WHERE a."tenant_id" = ctx AND a."learner_id" = p_learner_id
     AND a."reason" = 'safety_concern' AND a."service_context" = 'family'
     AND a."account_closed_at" IS NULL;
  GET DIAGNOSTICS dated = ROW_COUNT;
  RETURN dated;
END $$;
--> statement-breakpoint
-- Destruction, now also removing the kept subject with its last record.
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
      IF a."school_id" IS NULL THEN
        RAISE EXCEPTION 'safety_destruction_school_unknown: the school that created this record is not known, so no officer can instruct its destruction'
          USING ERRCODE = '23514';
      END IF;
      IF p_instruction_role <> 'records_officer' OR NOT EXISTS (
        SELECT 1 FROM public.school_safeguarding_contacts c
         WHERE c."tenant_id" = ctx AND c."school_id" = a."school_id" AND c."user_id" = p_instructed_by
           AND c."role" = 'records_officer' AND c."revoked_at" IS NULL
      ) THEN
        RAISE EXCEPTION 'safety_destruction_not_custodian: a school record is destroyed on the instruction of the records officer named by the school that created it'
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
     "retention_rule_ids", "instructed_by", "instruction_role", "school_id")
  VALUES
    (a."tenant_id", a."id", a."safety_category", a."service_context", a."jurisdiction", p_basis,
     a."retention_rule_ids", p_instructed_by, p_instruction_role, a."school_id")
  RETURNING "id" INTO destruction_id;

  DELETE FROM public.learner_adult_alerts x WHERE x."id" = a."id" AND x."tenant_id" = a."tenant_id";
  DELETE FROM public.safety_record_subjects s
   WHERE s."tenant_id" = a."tenant_id" AND s."learner_id" = a."learner_id"
     AND NOT EXISTS (
       SELECT 1 FROM public.learner_adult_alerts x
        WHERE x."tenant_id" = a."tenant_id" AND x."learner_id" = a."learner_id"
     );
  RETURN destruction_id;
END $$;
--> statement-breakpoint
-- Privileges: the runtime roles read the kept subject; nothing else.
REVOKE ALL ON "safety_record_subjects" FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON public.safety_record_subjects FROM %I', r);
      EXECUTE format('GRANT SELECT ON public.safety_record_subjects TO %I', r);
    END IF;
  END LOOP;
END $$;
