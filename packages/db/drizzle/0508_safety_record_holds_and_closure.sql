-- ============================================================================
-- 0508 safety records: legal holds at destruction, the closure date at
-- removal, and a destruction path for a fenced record (CC17; Codex's CX13
-- re-check of 2026-12-07, findings 1 and 2).
--
-- 1. Legal holds. `aivo_destroy_safety_alert` never looked at `legal_holds`,
--    so a records officer, the safety moderator or the retention rule could
--    destroy a record under an active hold. Both bases now refuse (23514
--    `safety_destruction_legal_hold`) while an unreleased, unexpired hold
--    covers the record's tenant, its learner, or the learner's district. The
--    check takes the lock hold placement takes (`privacy-hold:<tenant>`), so
--    a hold placed in a concurrent transaction is either seen or waits.
-- 2. The district outlives the profile. `safety_record_subjects` keeps the
--    learner's `district_id`, so a district-wide hold still covers a family
--    record after the learner row is gone.
-- 3. The closure date. `aivo_safety_record_account_closed` dated a family
--    record while the deletion request was still in review: data-governance
--    called it with the request in `processing` before identity was
--    verified, and a request rejected afterwards left the 7-year timer
--    running on a child whose profile was never removed. The function is
--    dropped. The learner delete trigger now dates the records, in the
--    transaction that removes the profile, and only when a family deletion
--    subject for the learner is being erased under an erasure DSAR that is
--    identity-verified and `fulfilling`, on a request that is `processing`.
--    In that case it first places an unknown context as family by 0501's
--    rule (a B2C_FAMILY tenant, no school, no active enrollment). Any other
--    delete is refused as before while a safety record is kept.
-- 4. A fenced record. A learner erased by a privacy job keeps the
--    privacy-erasure fence (0353) for good. The retention sweep cannot write
--    a fenced record's retention fields, so before this migration such a
--    record never came due. `aivo_destroy_fenced_safety_alert` takes the
--    worker's computed decision as arguments instead, for a fenced learner
--    only, and checks it as the rule basis does. Deleting the alert and
--    recording the destruction are not fenced writes; the fence is unchanged.
-- ============================================================================
ALTER TABLE "safety_record_subjects" ADD COLUMN IF NOT EXISTS "district_id" varchar(100);
--> statement-breakpoint
-- True while an active legal hold covers the record's tenant, learner or
-- district. Takes the hold-placement lock first. Called only from the
-- destruction functions below, which run as their owner.
CREATE OR REPLACE FUNCTION public.aivo_safety_record_held(p_tenant_id uuid, p_learner_id uuid)
RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('privacy-hold:' || p_tenant_id::text, 0));
  RETURN EXISTS (
    SELECT 1 FROM public.legal_holds h
     WHERE h."tenant_id" = p_tenant_id
       AND h."released_at" IS NULL
       AND (h."expires_at" IS NULL OR h."expires_at" > now())
       AND (
         (h."scope_type" = 'tenant' AND lower(h."scope_id") = p_tenant_id::text)
         OR (h."scope_type" = 'learner' AND lower(h."scope_id") = p_learner_id::text)
         OR (h."scope_type" = 'district' AND h."scope_id" IN (
           SELECT l."district_id" FROM public.learners l
            WHERE l."id" = p_learner_id AND l."tenant_id" = p_tenant_id AND l."district_id" IS NOT NULL
           UNION ALL
           SELECT s."district_id" FROM public.safety_record_subjects s
            WHERE s."tenant_id" = p_tenant_id AND s."learner_id" = p_learner_id AND s."district_id" IS NOT NULL
           UNION ALL
           SELECT f."district_id" FROM public.family_deletion_subjects f
             JOIN public.account_deletion_requests q ON q."id" = f."request_id"
            WHERE f."subject_type" = 'learner' AND f."subject_id" = p_learner_id
              AND q."tenant_id" = p_tenant_id AND f."district_id" IS NOT NULL
         ))
       )
  );
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_safety_record_held(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
-- Destruction: 0501's function, refusing under an active legal hold.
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
  IF public.aivo_safety_record_held(a."tenant_id", a."learner_id") THEN
    RAISE EXCEPTION 'safety_destruction_legal_hold: an active legal hold covers this record''s tenant, learner or district'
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
-- Rule-based destruction of a record whose learner carries the privacy-erasure
-- fence. The sweep cannot write the record's retention fields, so it passes
-- its decision: the checked rule ids, the due date and the keep-until date.
-- Only for a fenced learner; anything else goes through the rule basis above.
CREATE OR REPLACE FUNCTION public.aivo_destroy_fenced_safety_alert(
  p_alert_id uuid,
  p_retention_rule_ids jsonb,
  p_delete_due_at timestamptz,
  p_keep_until timestamptz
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
  IF NOT EXISTS (
    SELECT 1 FROM public.privacy_erasure_fences f
     WHERE f."subject_id" = a."learner_id" AND f."tenant_id" = a."tenant_id"
  ) THEN
    RAISE EXCEPTION 'safety_destruction_not_fenced: this learner is not under the privacy-erasure fence; record the decision and use the rule basis'
      USING ERRCODE = '22023';
  END IF;
  IF a."safety_category" = 'abuse_disclosure' THEN
    RAISE EXCEPTION 'safety_destruction_abuse_needs_custodian: an abuse disclosure is destroyed only on the custodian''s instruction (D14)'
      USING ERRCODE = '23514';
  END IF;
  IF p_retention_rule_ids IS NULL OR jsonb_typeof(p_retention_rule_ids) <> 'array'
     OR jsonb_array_length(p_retention_rule_ids) = 0 THEN
    RAISE EXCEPTION 'safety_destruction_not_due: no checked rule is named'
      USING ERRCODE = '23514';
  END IF;
  IF p_delete_due_at IS NULL OR p_delete_due_at > now() THEN
    RAISE EXCEPTION 'safety_destruction_not_due: no checked rule has made this record due'
      USING ERRCODE = '23514';
  END IF;
  IF (a."keep_until" IS NOT NULL AND a."keep_until" > now())
     OR (p_keep_until IS NOT NULL AND p_keep_until > now()) THEN
    RAISE EXCEPTION 'safety_destruction_before_keep_until: the law where the child is served requires keeping it until %', greatest(a."keep_until", p_keep_until)
      USING ERRCODE = '23514';
  END IF;
  IF public.aivo_safety_record_held(a."tenant_id", a."learner_id") THEN
    RAISE EXCEPTION 'safety_destruction_legal_hold: an active legal hold covers this record''s tenant, learner or district'
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.safety_record_destructions
    ("tenant_id", "alert_id", "safety_category", "service_context", "jurisdiction", "basis",
     "retention_rule_ids", "instructed_by", "instruction_role", "school_id")
  VALUES
    (a."tenant_id", a."id", a."safety_category", a."service_context", a."jurisdiction", 'retention_rule',
     p_retention_rule_ids, NULL, NULL, a."school_id")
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
-- Deleting a learner. A verified family erasure dates the family records as
-- it removes the profile; otherwise nothing is dated. The refusal and the
-- kept subject are 0501's, and the subject now keeps the district.
CREATE OR REPLACE FUNCTION public.aivo_learner_delete_safety_records()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  previous text := current_setting('app.tenant_id', true);
BEGIN
  PERFORM set_config('app.tenant_id', OLD."tenant_id"::text, true);
  IF EXISTS (
    SELECT 1 FROM public.learner_adult_alerts a
     WHERE a."tenant_id" = OLD."tenant_id" AND a."learner_id" = OLD."id" AND a."reason" = 'safety_concern'
       AND a."account_closed_at" IS NULL
  ) AND EXISTS (
    SELECT 1 FROM public.family_deletion_subjects s
      JOIN public.account_deletion_requests q ON q."id" = s."request_id"
      JOIN public.dsar_requests d ON d."id" = s."dsar_id"
     WHERE s."subject_type" = 'learner' AND s."subject_id" = OLD."id" AND s."disposition" = 'erase'
       AND q."tenant_id" = OLD."tenant_id" AND q."status" = 'processing'
       AND d."tenant_id" = OLD."tenant_id" AND d."subject_id" = OLD."id"
       AND d."type" = 'erasure' AND d."identity_verified" AND d."status" = 'fulfilling'
  ) THEN
    IF OLD."school_id" IS NULL
       AND EXISTS (SELECT 1 FROM public.tenants t WHERE t."id" = OLD."tenant_id" AND t."type" = 'B2C_FAMILY')
       AND NOT EXISTS (
      SELECT 1 FROM public.classroom_enrollments e
        JOIN public.classrooms c ON c."id" = e."classroom_id"
       WHERE e."learner_id" = OLD."id" AND c."tenant_id" = OLD."tenant_id" AND e."removed_at" IS NULL
    ) THEN
      UPDATE public.learner_adult_alerts a
         SET "service_context" = 'family'
       WHERE a."tenant_id" = OLD."tenant_id" AND a."learner_id" = OLD."id"
         AND a."reason" = 'safety_concern' AND a."service_context" IS NULL;
    END IF;
    UPDATE public.learner_adult_alerts a
       SET "account_closed_at" = now()
     WHERE a."tenant_id" = OLD."tenant_id" AND a."learner_id" = OLD."id"
       AND a."reason" = 'safety_concern' AND a."service_context" = 'family'
       AND a."account_closed_at" IS NULL;
  END IF;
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
    INSERT INTO public.safety_record_subjects ("tenant_id", "learner_id", "name", "date_of_birth", "district_id")
    VALUES (OLD."tenant_id", OLD."id", OLD."name", OLD."date_of_birth", OLD."district_id")
    ON CONFLICT ("tenant_id", "learner_id") DO NOTHING;
  END IF;
  DELETE FROM public.learner_adult_alerts a
   WHERE a."tenant_id" = OLD."tenant_id" AND a."learner_id" = OLD."id" AND a."reason" <> 'safety_concern';
  PERFORM set_config('app.tenant_id', coalesce(previous, ''), true);
  RETURN OLD;
END $$;
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_account_closed(uuid);
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_destroy_fenced_safety_alert(uuid, jsonb, timestamptz, timestamptz) FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.aivo_destroy_fenced_safety_alert(uuid, jsonb, timestamptz, timestamptz) TO %I', r);
    END IF;
  END LOOP;
END $$;
