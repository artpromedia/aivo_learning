-- ============================================================================
-- 0511 safety_moderator_grant_enforced: the database refuses a safety
-- moderator who holds no open grant (DV19; Devin's request in COORDINATION.md,
-- 2026-12-07, after the comms-svc routes began checking the 0509 grant).
--
-- comms-svc checks the grant before a moderator reads a child's disclosure
-- words or instructs a family record's destruction. Until now the database
-- took the role name on trust: any caller holding the runtime role could name
-- any user as 'safety_moderator'. Both functions now also require that the
-- named user is an active PLATFORM_ADMIN with an open grant.
--
-- What this does not do: the database cannot tell that the named user is the
-- person making the request. The service still authenticates the caller and
-- passes their own id; this check stops a service path from naming someone
-- who was never granted, or whose grant was revoked.
--
-- School records are unchanged: a records officer is checked against the
-- school's safeguarding contacts, as before. The 0510 decision functions
-- already check the grant through aivo_safety_record_custodian.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.aivo_granted_safety_moderator(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT p_user_id IS NOT NULL
     AND public.aivo_active_platform_admin(p_user_id)
     AND EXISTS (
       SELECT 1 FROM public.platform_safety_moderator_grants g
        WHERE g."user_id" = p_user_id AND g."revoked_at" IS NULL
     )
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_granted_safety_moderator(uuid) FROM PUBLIC;
--> statement-breakpoint
-- Destruction: 0508's function; a family record's moderator must hold an
-- open grant.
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
    ELSIF NOT public.aivo_granted_safety_moderator(p_instructed_by) THEN
      RAISE EXCEPTION 'safety_destruction_not_moderator: the instructing user is not an active PLATFORM_ADMIN with an open safety moderator grant'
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
-- The excerpt read path: 0477's function; a moderator reader must hold an
-- open grant. A designated reporter is checked as before.
CREATE OR REPLACE FUNCTION public.aivo_read_safety_disclosure_excerpt(
  p_excerpt_id uuid,
  p_reader_user_id uuid,
  p_reader_role text
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ctx uuid := nullif(current_setting('app.tenant_id', true), '')::uuid;
  row_excerpt public.safety_disclosure_excerpts%ROWTYPE;
BEGIN
  IF ctx IS NULL THEN
    RAISE EXCEPTION 'safety_disclosure_read_no_tenant: set app.tenant_id to the excerpt''s tenant'
      USING ERRCODE = '42501';
  END IF;
  IF p_reader_user_id IS NULL OR p_reader_role IS NULL
     OR p_reader_role NOT IN ('designated_reporter', 'safety_moderator') THEN
    RAISE EXCEPTION 'safety_disclosure_read_reader: a reader id and a reader role of designated_reporter or safety_moderator are required'
      USING ERRCODE = '22023';
  END IF;
  SELECT * INTO row_excerpt FROM public.safety_disclosure_excerpts e
   WHERE e."id" = p_excerpt_id AND e."tenant_id" = ctx;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'safety_disclosure_read_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF p_reader_role = 'designated_reporter' AND NOT EXISTS (
    SELECT 1 FROM public.school_safeguarding_contacts c
     WHERE c."tenant_id" = ctx AND c."user_id" = p_reader_user_id
       AND c."role" = 'designated_reporter' AND c."revoked_at" IS NULL
  ) THEN
    RAISE EXCEPTION 'safety_disclosure_read_not_designated: the reader is not a named designated reporter in this tenant'
      USING ERRCODE = '42501';
  END IF;
  IF p_reader_role = 'safety_moderator' AND NOT public.aivo_granted_safety_moderator(p_reader_user_id) THEN
    RAISE EXCEPTION 'safety_disclosure_read_not_moderator: the reader is not an active PLATFORM_ADMIN with an open safety moderator grant'
      USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.safety_disclosure_excerpt_reads
    ("tenant_id", "learner_id", "excerpt_id", "reader_user_id", "reader_role")
  VALUES (row_excerpt."tenant_id", row_excerpt."learner_id", row_excerpt."id", p_reader_user_id, p_reader_role);
  RETURN row_excerpt."excerpt";
END $$;
