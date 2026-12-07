-- ============================================================================
-- DOWN migration for journaled migration 0501_safety_record_subjects
-- Reverses: drizzle/0501_safety_record_subjects.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Stops if a kept subject exists, or a safety record's learner row is gone:
-- the foreign key to learners can't come back over an orphaned record, and
-- dropping the table would lose the child's name and date of birth while the
-- record is still kept. A record 0501 marked as a family record keeps that
-- context; 0500's rules accept it.
-- ============================================================================
DO $$
DECLARE kept bigint := 0; orphaned bigint := 0;
BEGIN
  SELECT count(*) INTO kept FROM public.safety_record_subjects;
  SELECT count(*) INTO orphaned FROM public.learner_adult_alerts a
   WHERE NOT EXISTS (SELECT 1 FROM public.learners l WHERE l."id" = a."learner_id");
  IF kept > 0 OR orphaned > 0 THEN
    RAISE EXCEPTION '0501 down: % kept subjects and % alerts whose learner row is gone; they would be lost', kept, orphaned;
  END IF;
END $$;
--> statement-breakpoint
-- The 0500 account-closed function.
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
-- The 0500 destruction function.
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
DROP TRIGGER IF EXISTS "learners_safety_records" ON "learners";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_delete_safety_records();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_learner_exists" ON "learner_adult_alerts";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_adult_alert_learner_exists();
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "learner_adult_alerts_learner_id_fkey";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts"
  ADD CONSTRAINT "learner_adult_alerts_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "learners"("id");
--> statement-breakpoint
DROP TABLE IF EXISTS "safety_record_subjects";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_subject_immutable();
