-- ============================================================================
-- 0500 safety-record custody and retention events (CC17 follow-up, D14 as
-- amended 2026-12-06; Devin's DV19 questions of 2026-12-06 15:03 UTC)
--
-- 1. A school safety record belongs to the school that created it.
--    `learner_adult_alerts.school_id` is set when the alert is raised: from
--    `learners.school_id`, or from the learner's one active classroom
--    enrollment when that is empty. A writer may pass it, and the database
--    refuses a school the learner doesn't attend. It is never changed.
--    `aivo_destroy_safety_alert` now accepts a custodian instruction only from
--    a named, unrevoked records officer of that school, and refuses a school
--    record whose school is unknown. 0498 accepted an officer of any school in
--    the tenant.
--
-- 2. Retention triggers have dates the database keeps:
--    - `services_ended_at` (school records): set when the learner no longer
--      attends the record's school (their school changes and no active
--      enrollment there remains, or their last enrollment there is removed);
--      cleared, with `delete_due_at`, if they come back.
--    - `account_closed_at` (family records): set by
--      `aivo_safety_record_account_closed(learner_id)`, which the family
--      deletion worker calls once a deletion request covering the learner is
--      `processing` or `completed`. The function refuses otherwise.
--    Only those two paths change either date.
--
-- 3. IDEA status at creation: `served_under_idea` is true when AIVO holds an
--    in-force IEP for the learner in the tenant (`sped_iep_plans` with
--    plan_type `iep`, an active version, and lifecycle `active` or an
--    amendment in progress). Otherwise it stays null, meaning unknown: a
--    school may serve a child under IDEA without keeping the IEP in AIVO.
--    The database refuses `false` (nothing in AIVO can show it) and refuses
--    any value on a family record.
-- ============================================================================
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "school_id" uuid;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "services_ended_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD COLUMN IF NOT EXISTS "account_closed_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "learner_adult_alerts_school_fk";
--> statement-breakpoint
-- No cascade: a school isn't removed while its safety records are kept.
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "learner_adult_alerts_school_fk"
  FOREIGN KEY ("school_id", "tenant_id") REFERENCES "schools" ("id", "tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_adult_alerts_school_idx"
  ON "learner_adult_alerts" ("tenant_id", "school_id") WHERE "school_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_custody_context";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "chk_learner_adult_alerts_custody_context" CHECK (
  ("school_id" IS NULL OR "service_context" = 'school')
  AND ("served_under_idea" IS NULL OR "service_context" = 'school')
  AND ("services_ended_at" IS NULL OR "service_context" = 'school')
  AND ("account_closed_at" IS NULL OR "service_context" = 'family')
);
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_event_dates";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" ADD CONSTRAINT "chk_learner_adult_alerts_event_dates" CHECK (
  ("services_ended_at" IS NULL OR "services_ended_at" >= "raised_at")
  AND ("account_closed_at" IS NULL OR "account_closed_at" >= "raised_at")
);
--> statement-breakpoint
ALTER TABLE "safety_record_destructions" ADD COLUMN IF NOT EXISTS "school_id" uuid;
--> statement-breakpoint
-- The schools a learner attends: their school, else the schools of their
-- active classroom enrollments. Reads under the caller's row security.
CREATE OR REPLACE FUNCTION public.aivo_learner_attends_school(p_tenant_id uuid, p_learner_id uuid, p_school_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.learners l
     WHERE l."id" = p_learner_id AND l."tenant_id" = p_tenant_id AND l."school_id" = p_school_id
  ) OR EXISTS (
    SELECT 1 FROM public.classroom_enrollments e
      JOIN public.classrooms c ON c."id" = e."classroom_id"
     WHERE e."learner_id" = p_learner_id AND c."tenant_id" = p_tenant_id
       AND c."school_id" = p_school_id AND e."removed_at" IS NULL
  )
$$;
--> statement-breakpoint
-- Who may change the event dates: only this migration's functions, which run
-- as their owner.
CREATE OR REPLACE FUNCTION public.aivo_safety_event_writer()
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT current_user = (
    SELECT pg_get_userbyid(p.proowner) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'aivo_safety_school_attendance_sync'
  )
$$;
--> statement-breakpoint
-- An alert is still never edited, except that the writer sets the place once,
-- the retention job records its decision, and this migration's functions keep
-- the event dates.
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
     OR (OLD."served_under_idea" IS NOT NULL AND NEW."served_under_idea" IS DISTINCT FROM OLD."served_under_idea")
     OR (OLD."school_id" IS NOT NULL AND NEW."school_id" IS DISTINCT FROM OLD."school_id") THEN
    RAISE EXCEPTION 'adult_alert_place_fixed: an alert''s place, school and service context are set once'
      USING ERRCODE = '23514';
  END IF;
  IF (NEW."services_ended_at" IS DISTINCT FROM OLD."services_ended_at"
      OR NEW."account_closed_at" IS DISTINCT FROM OLD."account_closed_at")
     AND NOT public.aivo_safety_event_writer() THEN
    RAISE EXCEPTION 'adult_alert_event_dates: services_ended_at and account_closed_at are kept by the database'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
-- The place, completed and checked when the alert is raised (or when its
-- service context or school is first recorded).
CREATE OR REPLACE FUNCTION public.aivo_adult_alert_place()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  derived uuid;
  candidates uuid[];
  in_force_iep boolean;
BEGIN
  IF TG_OP = 'INSERT'
     AND (NEW."services_ended_at" IS NOT NULL OR NEW."account_closed_at" IS NOT NULL)
     AND NOT public.aivo_safety_event_writer() THEN
    RAISE EXCEPTION 'adult_alert_event_dates: services_ended_at and account_closed_at are kept by the database'
      USING ERRCODE = '42501';
  END IF;
  IF NEW."service_context" IS DISTINCT FROM 'school' THEN
    RETURN NEW;
  END IF;
  IF NEW."served_under_idea" IS NOT DISTINCT FROM false
     AND (TG_OP = 'INSERT' OR OLD."served_under_idea" IS DISTINCT FROM false) THEN
    RAISE EXCEPTION 'adult_alert_idea_unknown: nothing in AIVO shows a learner is not served under IDEA; leave it null'
      USING ERRCODE = '23514';
  END IF;
  IF NOT (TG_OP = 'INSERT' OR OLD."service_context" IS NULL
          OR (OLD."school_id" IS NULL AND NEW."school_id" IS NOT NULL)) THEN
    RETURN NEW;
  END IF;

  IF NEW."school_id" IS NULL THEN
    SELECT l."school_id" INTO derived FROM public.learners l
     WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id";
    IF derived IS NULL THEN
      SELECT array_agg(DISTINCT c."school_id") INTO candidates
        FROM public.classroom_enrollments e
        JOIN public.classrooms c ON c."id" = e."classroom_id"
       WHERE e."learner_id" = NEW."learner_id" AND c."tenant_id" = NEW."tenant_id" AND e."removed_at" IS NULL;
      IF coalesce(array_length(candidates, 1), 0) = 1 THEN
        derived := candidates[1];
      END IF;
    END IF;
    NEW."school_id" := derived;
  ELSIF NOT public.aivo_learner_attends_school(NEW."tenant_id", NEW."learner_id", NEW."school_id") THEN
    RAISE EXCEPTION 'adult_alert_school_not_attended: the learner does not attend that school'
      USING ERRCODE = '23514';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.sped_iep_plans p
     WHERE p."tenant_id" = NEW."tenant_id" AND p."learner_id" = NEW."learner_id"
       AND p."plan_type" = 'iep' AND p."active_version_id" IS NOT NULL
       AND p."lifecycle_state" IN ('active', 'amendment_proposed', 'amendment_review')
  ) INTO in_force_iep;
  IF in_force_iep THEN
    NEW."served_under_idea" := true;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_place" ON "learner_adult_alerts";
--> statement-breakpoint
CREATE TRIGGER "learner_adult_alerts_place"
  BEFORE INSERT OR UPDATE OF "service_context", "school_id", "served_under_idea" ON "learner_adult_alerts"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_adult_alert_place();
--> statement-breakpoint
-- Recompute services_ended_at for one learner's school safety records. Runs as
-- its owner (called only from the triggers below), inside the learner's tenant.
CREATE OR REPLACE FUNCTION public.aivo_safety_school_attendance_sync(p_tenant_id uuid, p_learner_id uuid)
RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  previous text := current_setting('app.tenant_id', true);
BEGIN
  IF p_tenant_id IS NULL OR p_learner_id IS NULL THEN
    RETURN;
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  UPDATE public.learner_adult_alerts a
     SET "services_ended_at" = now()
   WHERE a."tenant_id" = p_tenant_id AND a."learner_id" = p_learner_id
     AND a."reason" = 'safety_concern' AND a."service_context" = 'school'
     AND a."school_id" IS NOT NULL AND a."services_ended_at" IS NULL
     AND NOT public.aivo_learner_attends_school(p_tenant_id, p_learner_id, a."school_id");
  UPDATE public.learner_adult_alerts a
     SET "services_ended_at" = NULL, "delete_due_at" = NULL, "retention_resolved_at" = NULL
   WHERE a."tenant_id" = p_tenant_id AND a."learner_id" = p_learner_id
     AND a."reason" = 'safety_concern' AND a."service_context" = 'school'
     AND a."school_id" IS NOT NULL AND a."services_ended_at" IS NOT NULL
     AND public.aivo_learner_attends_school(p_tenant_id, p_learner_id, a."school_id");
  PERFORM set_config('app.tenant_id', coalesce(previous, ''), true);
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_safety_attendance_from_learner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW."school_id" IS DISTINCT FROM OLD."school_id" THEN
    PERFORM public.aivo_safety_school_attendance_sync(NEW."tenant_id", NEW."id");
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_safety_attendance_from_enrollment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  row_learner uuid;
  row_classroom uuid;
  row_tenant uuid;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    row_learner := OLD."learner_id";
    row_classroom := OLD."classroom_id";
    SELECT c."tenant_id" INTO row_tenant FROM public.classrooms c WHERE c."id" = row_classroom;
    PERFORM public.aivo_safety_school_attendance_sync(row_tenant, row_learner);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT c."tenant_id" INTO row_tenant FROM public.classrooms c WHERE c."id" = NEW."classroom_id";
    PERFORM public.aivo_safety_school_attendance_sync(row_tenant, NEW."learner_id");
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learners_safety_attendance" ON "learners";
--> statement-breakpoint
CREATE TRIGGER "learners_safety_attendance"
  AFTER UPDATE OF "school_id" ON "learners"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_attendance_from_learner();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "classroom_enrollments_safety_attendance" ON "classroom_enrollments";
--> statement-breakpoint
CREATE TRIGGER "classroom_enrollments_safety_attendance"
  AFTER INSERT OR UPDATE OF "removed_at", "classroom_id", "learner_id" OR DELETE ON "classroom_enrollments"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_attendance_from_enrollment();
--> statement-breakpoint
-- The family deletion worker records that a family learner's account closed.
-- Refused unless a deletion request covering the learner is being or has been
-- carried out. Returns how many records it dated.
CREATE OR REPLACE FUNCTION public.aivo_safety_record_account_closed(p_learner_id uuid)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ctx uuid := nullif(current_setting('app.tenant_id', true), '')::uuid;
  owner_id uuid;
  dated integer;
BEGIN
  IF ctx IS NULL THEN
    RAISE EXCEPTION 'safety_account_closed_no_tenant: set app.tenant_id to the learner''s tenant'
      USING ERRCODE = '42501';
  END IF;
  SELECT l."parent_id" INTO owner_id FROM public.learners l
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
  UPDATE public.learner_adult_alerts a
     SET "account_closed_at" = now()
   WHERE a."tenant_id" = ctx AND a."learner_id" = p_learner_id
     AND a."reason" = 'safety_concern' AND a."service_context" = 'family'
     AND a."account_closed_at" IS NULL;
  GET DIAGNOSTICS dated = ROW_COUNT;
  RETURN dated;
END $$;
--> statement-breakpoint
-- Destruction, now bound to the creating school for school records.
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
  RETURN destruction_id;
END $$;
--> statement-breakpoint
-- Privileges. Runtime roles call the account-closed function; the attendance
-- sync and its triggers are not callable by them.
REVOKE ALL ON FUNCTION public.aivo_safety_school_attendance_sync(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_safety_record_account_closed(uuid) FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.aivo_safety_record_account_closed(uuid) TO %I', r);
    END IF;
  END LOOP;
END $$;
