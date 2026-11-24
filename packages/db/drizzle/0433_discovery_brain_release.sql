-- Candidate configuration and serving pointer are deliberate separate records.
-- All functions use invoker privileges. The assessment service checks the current
-- child-scoped grant and consent before invoking a mutation in its transaction.
CREATE TABLE discovery_brain_registry (
  learner_id uuid PRIMARY KEY REFERENCES learners(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  brain_id uuid NOT NULL UNIQUE,
  candidate_revision_id uuid,
  active_revision_id uuid,
  legacy_revision_id uuid,
  erased boolean NOT NULL DEFAULT false
);
--> statement-breakpoint
CREATE TABLE discovery_brain_erasures (
  learner_id uuid PRIMARY KEY REFERENCES discovery_brain_registry(learner_id) ON DELETE CASCADE,
  retry_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  last_error_code text
);
--> statement-breakpoint
CREATE TABLE discovery_brain_versions (
  revision_id uuid PRIMARY KEY REFERENCES learner_adaptive_profiles(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES discovery_brain_registry(learner_id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  report_id uuid NOT NULL,
  profile_version integer NOT NULL CHECK (profile_version > 0),
  seed_id uuid NOT NULL REFERENCES brain_seed_templates(id),
  seed_version integer NOT NULL,
  seed_level text NOT NULL,
  seed_template jsonb NOT NULL,
  kt_priors jsonb NOT NULL,
  profile jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  approved_by uuid,
  approved_role text,
  UNIQUE (learner_id, profile_version),
  UNIQUE (learner_id, session_id, report_id)
);
--> statement-breakpoint
CREATE TABLE discovery_brain_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Erasure clears these opaque child/revision references while retaining counts.
  learner_id uuid,
  revision_id uuid,
  action text NOT NULL CHECK(action IN ('finalized','approved','correction','master_update','rollback','deleted')),
  actor_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE FUNCTION reserve_discovery_brain(t uuid, c uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE reg discovery_brain_registry%ROWTYPE; ids uuid[]; legacy uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('adaptive_profile:' || c::text));
  PERFORM 1 FROM learners WHERE id=c AND tenant_id=t FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown discovery learner scope' USING ERRCODE='42501'; END IF;
  SELECT * INTO reg FROM discovery_brain_registry WHERE learner_id=c FOR UPDATE;
  IF FOUND THEN
    IF reg.erased THEN
      IF EXISTS(SELECT 1 FROM discovery_brain_erasures WHERE learner_id=c) OR NOT discovery_has_consent(t,c)
        THEN RAISE EXCEPTION 'discovery work erased' USING ERRCODE='42501'; END IF;
      UPDATE discovery_brain_registry SET erased=false,brain_id=gen_random_uuid() WHERE learner_id=c RETURNING * INTO reg;
    END IF;
    RETURN reg.brain_id;
  END IF;
  SELECT array_agg(id ORDER BY id) INTO ids FROM brain_states WHERE learner_id=c;
  IF cardinality(ids)>1 OR EXISTS (SELECT 1 FROM brain_states WHERE learner_id=c AND tenant_id<>t)
    THEN RAISE EXCEPTION 'ambiguous legacy brain: reconcile child identity before enrollment'; END IF;
  -- Import only the demonstrably authorized old pin. A candidate alone never
  -- gives a teachable release. Keep identity, placements and history in place.
  SELECT p.id INTO legacy FROM brain_states b JOIN learner_adaptive_profiles p
    ON p.id=b.learning_profile_revision_id AND p.profile_version=b.learning_profile_version
    AND p.learner_id=b.learner_id AND p.tenant_id=b.tenant_id
    WHERE b.id=ids[1] AND b.tenant_id=t AND b.learner_id=c AND b.approval_status IN ('approved','amended')
    AND p.review_status='approved' AND p.guardian_review_status<>'changes_requested' AND discovery_has_consent(t,c)
    AND NOT EXISTS (SELECT 1 FROM learner_adaptive_profiles newer WHERE newer.tenant_id=t AND newer.learner_id=c
       AND newer.review_status='approved' AND newer.profile_version>p.profile_version);
  INSERT INTO discovery_brain_registry(tenant_id,learner_id,brain_id,legacy_revision_id)
    VALUES(t,c,coalesce(ids[1], gen_random_uuid()),legacy) RETURNING * INTO reg;
  RETURN reg.brain_id;
END $$;
--> statement-breakpoint
CREATE FUNCTION next_discovery_profile_version(t uuid,c uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  PERFORM reserve_discovery_brain(t,c);
  SELECT coalesce(max(profile_version),0)+1 INTO n FROM learner_adaptive_profiles WHERE learner_id=c;
  RETURN n;
END $$;
--> statement-breakpoint
CREATE FUNCTION discovery_has_consent(t uuid,c uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT granted AND revoked_at IS NULL AND (effective_from IS NULL OR effective_from<=now())
    AND (effective_until IS NULL OR effective_until>=now())
    FROM consents,learners l WHERE l.id=c AND l.tenant_id=t AND consent_type='child_data_collection'
      AND subject_id IN (l.id,l.user_id) ORDER BY consents.created_at DESC,consents.id DESC LIMIT 1),false)
$$;
--> statement-breakpoint
CREATE FUNCTION discovery_brain_gate(t uuid,c uuid)
RETURNS TABLE(managed boolean,active_revision_id uuid,active_profile_version integer,brain_id uuid)
LANGUAGE sql STABLE AS $$
  SELECT reg.learner_id IS NOT NULL OR child.id IS NULL,
    CASE WHEN permitted.ok THEN p.id END,
    CASE WHEN permitted.ok THEN p.profile_version END, reg.brain_id
  FROM (VALUES (1)) AS one(i)
  LEFT JOIN learners child ON child.id=c AND child.tenant_id=t
  LEFT JOIN discovery_brain_registry reg ON reg.learner_id=child.id AND reg.tenant_id=t
  LEFT JOIN discovery_brain_versions v ON v.revision_id=reg.active_revision_id AND v.learner_id=c
  LEFT JOIN learner_adaptive_profiles p ON p.id=coalesce(reg.active_revision_id,reg.legacy_revision_id) AND p.tenant_id=t AND p.learner_id=c
  LEFT JOIN brain_states b ON b.id=reg.brain_id AND b.learner_id=c AND b.tenant_id=t
  CROSS JOIN LATERAL (SELECT NOT reg.erased AND
       ((v.approved_at IS NOT NULL AND v.revision_id=p.id AND v.profile_version=p.profile_version)
        OR (reg.active_revision_id IS NULL AND reg.legacy_revision_id=p.id))
       AND p.review_status='approved' AND p.guardian_review_status<>'changes_requested'
       AND b.approval_status IN ('approved','amended') AND b.learning_profile_revision_id=p.id
       AND b.learning_profile_version=p.profile_version AND discovery_has_consent(t,c) AS ok) permitted
$$;
--> statement-breakpoint
CREATE FUNCTION stage_discovery_brain(t uuid,c uuid,s uuid,r uuid,p uuid,n integer,doc jsonb)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE bid uuid; prior discovery_brain_versions%ROWTYPE; seed brain_seed_templates%ROWTYPE;
  level_name text; placements jsonb; provenance jsonb; required_entries jsonb; accountable_rows jsonb; access_fields jsonb; field_sources jsonb;
BEGIN
  bid := reserve_discovery_brain(t,c);
  IF doc->>'schemaVersion' IS DISTINCT FROM 'aivo.discovery.profile/1'
    OR doc->>'learnerId' IS DISTINCT FROM c::text OR doc#>>'{report,learnerId}' IS DISTINCT FROM c::text
    OR doc#>>'{report,sessionId}' IS DISTINCT FROM s::text OR doc#>>'{report,id}' IS DISTINCT FROM r::text
    OR doc#>>'{report,profileVersion}' IS DISTINCT FROM n::text
    OR coalesce(trim(doc->>'enrolledGrade'),'')='' OR jsonb_typeof(doc->'observed') IS DISTINCT FROM 'array'
    OR doc->'observed' IS DISTINCT FROM doc#>'{report,rows}'
    OR jsonb_typeof(doc#>'{reported,supports}') IS DISTINCT FROM 'array'
    THEN RAISE EXCEPTION 'mismatched discovery evidence or report'; END IF;
  SELECT * INTO prior FROM discovery_brain_versions WHERE learner_id=c AND session_id=s AND report_id=r;
  IF FOUND THEN
    IF prior.revision_id<>p OR prior.profile_version<>n OR prior.profile<>doc THEN RAISE EXCEPTION 'conflicting finalization replay'; END IF;
    RETURN bid;
  END IF;
  IF n<>next_discovery_profile_version(t,c) THEN RAISE EXCEPTION 'profile version changed' USING ERRCODE='40001'; END IF;
  SELECT functioning_level_profile->>'level' INTO level_name FROM brain_states WHERE id=bid;
  IF nullif(level_name,'') IS NULL THEN
    SELECT coalesce(functioning_level::text,'STANDARD') INTO level_name FROM learners WHERE id=c AND tenant_id=t;
  END IF;
  SELECT * INTO seed FROM brain_seed_templates WHERE functioning_level=level_name ORDER BY version DESC,id LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'master seed unavailable: %',level_name USING ERRCODE='55000'; END IF;
  -- No parsing human-facing strings, guessed grades, or extrapolation from speech/SEL.
  -- Calibrated academic placements can be supplied only by the server's evidence producer.
  placements := coalesce(doc->'academicPlacements','{}');
  IF jsonb_typeof(placements)<>'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(placements) k
    WHERE k IN ('speech','sel') OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(doc->'observed') x
    WHERE x#>>'{measurement,subjectKey}'=k AND k IN ('reading','writing','math')
      AND x->>'status' IN ('measured_point','measured_range')
      AND jsonb_typeof(x#>'{measurement,gradeLow}')='number' AND jsonb_typeof(x#>'{measurement,gradeHigh}')='number'
      AND x#>'{measurement,gradeLow}'=placements->k->'gradeLow' AND x#>'{measurement,gradeHigh}'=placements->k->'gradeHigh'
      AND x#>>'{measurement,scaleDigest}'=placements->k->>'scaleDigest'
      AND jsonb_array_length(x->'sourceRefs')>0))
    THEN RAISE EXCEPTION 'academic placement lacks scoped measurement'; END IF;
  SELECT coalesce(jsonb_object_agg('observed.'||(x->>'key'),jsonb_build_object(
    'source','observed','evidenceIds',x->'sourceRefs','confidence',x->'confidence',
    'status',x->'status','nextStep',x->'nextStep')),'{}') INTO provenance
    FROM jsonb_array_elements(doc->'observed') x;
  SELECT coalesce(jsonb_agg(jsonb_build_object('source',authority,'accommodation',token,'required',true,'confidence',1)
         ORDER BY token),'[]') INTO required_entries FROM (
    SELECT token, coalesce((SELECT CASE
      WHEN lower(f->>'source') LIKE '%iep%' THEN 'iep' WHEN lower(f->>'source') LIKE '%therap%' THEN 'therapist'
      WHEN lower(f->>'source') LIKE '%parent%' THEN 'parent' WHEN lower(f->>'source') LIKE '%teacher%' THEN 'teacher'
      ELSE 'system' END FROM jsonb_array_elements(coalesce(doc#>'{reported,fields}','[]')) f
      WHERE f->>'field'='support' AND f->>'value'=token ORDER BY
      CASE WHEN lower(f->>'source') LIKE '%iep%' THEN 0 WHEN lower(f->>'source') LIKE '%therap%' THEN 1 ELSE 2 END LIMIT 1),'system') authority
    FROM (SELECT DISTINCT jsonb_array_elements_text(doc#>'{reported,supports}') AS token) tokens
  ) entries;
  SELECT coalesce(jsonb_object_agg('reported.'||field,contributions),'{}') INTO field_sources FROM (
    SELECT f->>'field' AS field,jsonb_agg(f ORDER BY f->>'source',f->>'value') AS contributions
      FROM jsonb_array_elements(coalesce(doc#>'{reported,fields}','[]')) f GROUP BY f->>'field') src;
  access_fields:=jsonb_strip_nulls(jsonb_build_object(
    'audioSupportRequired',CASE WHEN doc#>'{reported,supports}' ? 'readDirections' THEN true END,
    'responseMode',CASE WHEN doc#>'{reported,supports}' ? 'aac' THEN 'aac'
       ELSE (SELECT f->>'value' FROM jsonb_array_elements(coalesce(doc#>'{reported,fields}','[]')) f
          WHERE f->>'field'='responseMode' ORDER BY CASE f->>'source' WHEN 'learner_choice' THEN 0 ELSE 1 END,f->>'value' LIMIT 1) END,
    'readingAccessLevel',placements#>>'{reading,currentIndependentLevel}'));
  accountable_rows := jsonb_build_object('observations',doc->'observed','reported',doc->'reported',
    'conflicts',coalesce(doc->'conflicts','[]'),'interests',
    CASE WHEN coalesce(doc#>>'{reported,theme}','')='' THEN '[]'::jsonb ELSE jsonb_build_array(doc#>>'{reported,theme}') END);
  INSERT INTO learner_adaptive_profiles(id,tenant_id,learner_id,profile_version,enrolled_grade,target_curriculum_grade,
    academic_placements,access_profile,accommodations,field_provenance,synthesis_profile,revision_reason,review_status,
    assessment_method,assessed_at,synthesis_version)
  VALUES(p,t,c,n,doc->>'enrolledGrade',doc->>'enrolledGrade',placements,access_fields,required_entries,
    provenance || field_sources || jsonb_build_object('reported',jsonb_build_object('source','reported','evidenceIds',doc#>'{reported,sourceRefs}')),
    accountable_rows,'baseline','pending_review','generated_discovery',(doc#>>'{report,completedAt}')::timestamptz,'aivo.discovery.profile/1');
  INSERT INTO discovery_brain_versions(revision_id,learner_id,session_id,report_id,profile_version,
    seed_id,seed_version,seed_level,seed_template,kt_priors,profile)
    VALUES(p,c,s,r,n,seed.id,seed.version,seed.functioning_level,seed.template,coalesce(seed.kt_priors,'{}'),doc);
  UPDATE discovery_brain_registry SET candidate_revision_id=p WHERE learner_id=c;
  INSERT INTO discovery_brain_events(learner_id,revision_id,action) VALUES(c,p,'finalized');
  RETURN bid;
END $$;
--> statement-breakpoint
CREATE FUNCTION approve_discovery_brain(t uuid,c uuid,s uuid,r uuid,p uuid,n integer,actor uuid,role_name text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE bid uuid; reg discovery_brain_registry%ROWTYPE; v discovery_brain_versions%ROWTYPE; support_tokens jsonb; scope_release text;
BEGIN
  IF actor IS NULL OR lower(role_name) NOT IN ('parent','teacher') OR role_name IS NULL
    THEN RAISE EXCEPTION 'scoped parent or teacher required' USING ERRCODE='42501'; END IF;
  bid := reserve_discovery_brain(t,c);
  SELECT * INTO reg FROM discovery_brain_registry WHERE learner_id=c FOR UPDATE;
  SELECT * INTO v FROM discovery_brain_versions WHERE revision_id=p AND learner_id=c AND session_id=s
    AND report_id=r AND profile_version=n FOR UPDATE;
  IF NOT FOUND OR reg.candidate_revision_id IS DISTINCT FROM p
    THEN RAISE EXCEPTION 'stale discovery report' USING ERRCODE='40001'; END IF;
  IF reg.active_revision_id=p AND v.approved_at IS NOT NULL THEN RETURN bid; END IF;
  -- Serialize restoration / release with collection withdrawal.
  IF NOT discovery_has_consent(t,c) THEN RAISE EXCEPTION 'consent not effective' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(DISTINCT x ORDER BY x),'[]') INTO support_tokens FROM jsonb_array_elements(
    coalesce(v.seed_template->'active_accommodations','[]') || (v.profile#>'{reported,supports}')) x;
  scope_release := current_setting('aivo.release_child',true);
  PERFORM set_config('aivo.release_child',c::text,true);
  UPDATE learner_adaptive_profiles SET review_status='approved',reviewed_by=actor,reviewed_at=now(),effective_at=now()
    WHERE learner_id=c AND tenant_id=t AND id=p AND profile_version=n AND review_status='pending_review';
  IF NOT FOUND THEN RAISE EXCEPTION 'profile no longer pending'; END IF;
  UPDATE discovery_brain_versions SET approved_at=now(),approved_by=actor,approved_role=lower(role_name) WHERE revision_id=p;
  UPDATE discovery_brain_registry SET active_revision_id=p,legacy_revision_id=NULL WHERE learner_id=c;
  -- The seed holds skill priors, separate from observed relative grade placement. Do not overwrite
  -- accumulated mastery, scaffold state, episodic memory, IEP or sensory history on a re-release.
  INSERT INTO brain_states(id,tenant_id,learner_id,learning_profile_revision_id,learning_profile_version,
      approval_status,mastery_levels,active_accommodations,active_tutors,functional_curriculum,functioning_level_profile)
    VALUES(bid,t,c,p,n,'approved',coalesce(v.seed_template->'mastery_levels','{}'),support_tokens,
      coalesce(v.seed_template->'active_tutors','[]'),coalesce(v.seed_template->'functional_curriculum','{}'),
      jsonb_build_object('level',v.seed_level,'master_brain_version',v.seed_version,'seed_id',v.seed_id))
    ON CONFLICT(id) DO UPDATE SET learning_profile_revision_id=p,learning_profile_version=n,
      approval_status='approved',mastery_levels=EXCLUDED.mastery_levels||coalesce(brain_states.mastery_levels,'{}'),
      active_accommodations=EXCLUDED.active_accommodations,active_tutors=EXCLUDED.active_tutors,
      functional_curriculum=coalesce(brain_states.functional_curriculum,'{}')||EXCLUDED.functional_curriculum,
      functioning_level_profile=coalesce(brain_states.functioning_level_profile,'{}')||EXCLUDED.functioning_level_profile,
      version=coalesce(brain_states.version,0)+1,state_seq=brain_states.state_seq+1,updated_at=now()
    WHERE brain_states.learner_id=c AND brain_states.tenant_id=t;
  IF NOT FOUND THEN RAISE EXCEPTION 'brain belongs to another child'; END IF;
  INSERT INTO discovery_brain_events(learner_id,revision_id,action,actor_id) VALUES(c,p,'approved',actor);
  PERFORM set_config('aivo.release_child',coalesce(scope_release,''),true);
  RETURN bid;
END $$;
--> statement-breakpoint
CREATE FUNCTION protect_discovery_brain() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE reg discovery_brain_registry%ROWTYPE;
BEGIN
  IF TG_OP='INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtext('adaptive_profile:' || NEW.learner_id::text));
  ELSIF (NEW.id,NEW.tenant_id,NEW.learner_id) IS DISTINCT FROM (OLD.id,OLD.tenant_id,OLD.learner_id)
    AND EXISTS(SELECT 1 FROM discovery_brain_registry WHERE learner_id IN (NEW.learner_id,OLD.learner_id))
    THEN RAISE EXCEPTION 'cannot reassign a discovery brain'; END IF;
  SELECT * INTO reg FROM discovery_brain_registry WHERE learner_id=NEW.learner_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF NEW.id<>reg.brain_id OR NEW.tenant_id<>reg.tenant_id OR reg.erased THEN
    RAISE EXCEPTION 'discovery brain identity is fixed'; END IF;
  IF current_setting('aivo.release_child',true) IS DISTINCT FROM NEW.learner_id::text THEN
    IF TG_OP='INSERT' OR (NEW.learning_profile_revision_id,NEW.learning_profile_version,NEW.approval_status,
        NEW.functioning_level_profile,NEW.active_accommodations,NEW.active_tutors,NEW.functional_curriculum)
      IS DISTINCT FROM (OLD.learning_profile_revision_id,OLD.learning_profile_version,OLD.approval_status,
        OLD.functioning_level_profile,OLD.active_accommodations,OLD.active_tutors,OLD.functional_curriculum)
      THEN RAISE EXCEPTION 'discovery report approval required' USING ERRCODE='42501'; END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_brain_single_writer BEFORE INSERT OR UPDATE ON brain_states
  FOR EACH ROW EXECUTE FUNCTION protect_discovery_brain();
--> statement-breakpoint
CREATE FUNCTION protect_discovery_profile() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (EXISTS (SELECT 1 FROM discovery_brain_versions WHERE revision_id=OLD.id)
    OR EXISTS (SELECT 1 FROM discovery_brain_registry WHERE legacy_revision_id=OLD.id))
    AND (to_jsonb(NEW)-ARRAY['guardian_review_status','guardian_reviewed_by','guardian_reviewed_at','guardian_review_note'])
       IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['guardian_review_status','guardian_reviewed_by','guardian_reviewed_at','guardian_review_note'])
    AND current_setting('aivo.release_child',true) IS DISTINCT FROM OLD.learner_id::text
    THEN RAISE EXCEPTION 'immutable discovery revision' USING ERRCODE='42501'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_profile_immutable BEFORE UPDATE ON learner_adaptive_profiles
  FOR EACH ROW EXECUTE FUNCTION protect_discovery_profile();
--> statement-breakpoint
-- The HTTP route resolves the parent / assigned teacher and expected candidate for this child.
-- The version is immutable; correction, upgrade and rollback each require a new approval.
CREATE FUNCTION revise_discovery_brain(t uuid,c uuid,expected uuid,op text,changes jsonb,actor uuid,role_name text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE source discovery_brain_versions%ROWTYPE; prior discovery_brain_versions%ROWTYPE; reg discovery_brain_registry%ROWTYPE;
  doc jsonb; r uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); n integer; ref text;
BEGIN
  IF op NOT IN ('correction','master_update','rollback') OR op IS NULL OR actor IS NULL OR
     coalesce(lower(role_name),'') NOT IN ('parent','teacher') OR jsonb_typeof(changes) IS DISTINCT FROM 'object'
     THEN RAISE EXCEPTION 'invalid revision request'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'),hashtext(c::text));
  IF NOT discovery_has_consent(t,c) THEN RAISE EXCEPTION 'consent not effective' USING ERRCODE='42501'; END IF;
  -- Same run -> profile lock order as the assessment worker.
  PERFORM 1 FROM discovery_player_runs WHERE tenant_id=t AND learner_id=c AND profile_revision=expected AND phase IN ('review','approved') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'report changed' USING ERRCODE='40001'; END IF;
  n:=next_discovery_profile_version(t,c);
  SELECT * INTO reg FROM discovery_brain_registry WHERE learner_id=c;
  IF reg.candidate_revision_id IS DISTINCT FROM expected THEN RAISE EXCEPTION 'report changed' USING ERRCODE='40001'; END IF;
  SELECT * INTO STRICT prior FROM discovery_brain_versions WHERE revision_id=expected AND learner_id=c;
  source:=prior;
  IF op='rollback' THEN
    IF changes - 'targetRevisionId'<>'{}' OR NOT changes ? 'targetRevisionId' THEN RAISE EXCEPTION 'invalid rollback'; END IF;
    SELECT * INTO source FROM discovery_brain_versions WHERE revision_id=(changes->>'targetRevisionId')::uuid
        AND learner_id=c AND approved_at IS NOT NULL AND profile_version<prior.profile_version;
    IF NOT FOUND THEN RAISE EXCEPTION 'no approved rollback target for this child'; END IF;
  ELSIF op='master_update' THEN
    IF changes<>'{}' OR NOT EXISTS (SELECT 1 FROM brain_seed_templates WHERE functioning_level=prior.seed_level AND version>prior.seed_version)
      THEN RAISE EXCEPTION 'no published master update'; END IF;
  ELSE
    IF changes='{}' OR changes-ARRAY['supports','theme','reported']<>'{}' OR
       (changes ? 'theme' AND (jsonb_typeof(changes->'theme')<>'string' OR length(changes->>'theme')>80)) OR
       (changes ? 'supports' AND jsonb_typeof(changes->'supports')<>'array') THEN RAISE EXCEPTION 'only reported settings can be corrected'; END IF;
    IF changes ? 'supports' AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(changes->'supports') tok WHERE tok NOT IN
       ('readDirections','readPassage','largeText','quietLayout','breaks','untimed','aac')) THEN RAISE EXCEPTION 'unknown support'; END IF;
  END IF;
  doc:=source.profile;
  IF op='correction' THEN
    ref:=lower(role_name)||':correction:'||p::text;
    IF changes ? 'reported' AND (jsonb_typeof(changes->'reported') IS DISTINCT FROM 'object'
       OR changes#>'{reported,supports}' IS DISTINCT FROM changes->'supports'
       OR (changes ? 'theme' AND changes#>'{reported,theme}' IS DISTINCT FROM changes->'theme')
       OR jsonb_typeof(changes#>'{reported,fields}') IS DISTINCT FROM 'array'
       OR NOT coalesce(changes#>'{reported,sourceRefs}','[]') @> coalesce(source.profile#>'{reported,sourceRefs}','[]'))
      THEN RAISE EXCEPTION 'invalid correction projection'; END IF;
    doc:=jsonb_set(doc,'{reported}',coalesce(changes->'reported',doc->'reported')||(changes-'reported')||
       jsonb_build_object('sourceRefs',coalesce(changes#>'{reported,sourceRefs}',doc#>'{reported,sourceRefs}','[]')||to_jsonb(ref)));
    IF changes ? 'supports' AND EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(source.profile#>'{reported,fields}','[]')) f
      WHERE f->>'field'='support' AND (lower(f->>'source') LIKE '%iep%' OR lower(f->>'source') LIKE '%therap%')
        AND NOT (changes->'supports' ? (f->>'value'))) THEN RAISE EXCEPTION 'protected support requires source-plan correction'; END IF;
    doc:=jsonb_set(doc,'{report,supports}',(SELECT coalesce(jsonb_agg(CASE tok
      WHEN 'readDirections' THEN 'Read directions aloud' WHEN 'readPassage' THEN 'Read passages aloud when permitted'
      WHEN 'largeText' THEN 'Large text' WHEN 'quietLayout' THEN 'Quiet layout' WHEN 'breaks' THEN 'Breaks'
      WHEN 'untimed' THEN 'Extended time' WHEN 'aac' THEN 'AAC' END ORDER BY tok),'[]') FROM jsonb_array_elements_text(doc#>'{reported,supports}') tok));
    -- The previous immutable snapshot retains original statements. The scoped correction
    -- projection carries the reporting service's conflicts for this revision.
    doc:=jsonb_set(doc,'{conflicts}',coalesce(changes#>'{reported,conflicts}',doc->'conflicts','[]'));
  END IF;
  doc:=jsonb_set(jsonb_set(jsonb_set(doc,'{report,id}',to_jsonb(r::text)),
         '{report,profileVersion}',to_jsonb(n)),'{report,sessionId}',to_jsonb(prior.session_id::text));
  PERFORM stage_discovery_brain(t,c,prior.session_id,r,p,n,doc);
  IF op<>'master_update' THEN
    UPDATE discovery_brain_versions SET seed_id=source.seed_id,seed_version=source.seed_version,seed_level=source.seed_level,
      seed_template=source.seed_template,kt_priors=source.kt_priors WHERE revision_id=p;
  END IF;
  UPDATE discovery_player_runs SET reported=doc->'reported', report_id=r,profile_revision=p,profile_version=n,report=doc->'report',phase='review'
    WHERE id=prior.session_id AND tenant_id=t AND learner_id=c AND profile_revision=expected;
  IF NOT FOUND THEN RAISE EXCEPTION 'report changed' USING ERRCODE='40001'; END IF;
  INSERT INTO discovery_brain_events(learner_id,revision_id,action,actor_id) VALUES(c,p,op,actor);
  RETURN r;
END $$;
--> statement-breakpoint
CREATE FUNCTION erase_discovery_brain(t uuid,c uuid,actor uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE reg discovery_brain_registry%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'),hashtext(c::text));
  PERFORM pg_advisory_xact_lock(hashtext('adaptive_profile:'||c::text));
  SELECT * INTO reg FROM discovery_brain_registry WHERE tenant_id=t AND learner_id=c FOR UPDATE;
  IF NOT FOUND OR (reg.erased AND NOT EXISTS(SELECT 1 FROM discovery_brain_erasures WHERE learner_id=c)) THEN RETURN; END IF;
  UPDATE discovery_brain_registry SET erased=true,candidate_revision_id=NULL,active_revision_id=NULL,legacy_revision_id=NULL WHERE learner_id=c;
  DELETE FROM discovery_player_runs WHERE tenant_id=t AND learner_id=c;
  DELETE FROM brain_state_snapshots WHERE learner_id=c AND brain_state_id=reg.brain_id;
  DELETE FROM brain_states WHERE id=reg.brain_id AND tenant_id=t AND learner_id=c;
  DELETE FROM learner_adaptive_profiles WHERE tenant_id=t AND learner_id=c;
  UPDATE discovery_brain_events SET learner_id=NULL,revision_id=NULL,actor_id=NULL WHERE learner_id=c;
  DELETE FROM discovery_brain_erasures WHERE learner_id=c;
  INSERT INTO discovery_brain_events(action) VALUES('deleted');
END $$;
--> statement-breakpoint
CREATE FUNCTION drain_discovery_erasures(batch integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE job record; cleared integer:=0;
BEGIN
  -- No row lock is held while taking the child locks. A concurrent claimant can
  -- repeat the same operation; it observes an already-cleared queue entry.
  FOR job IN SELECT q.learner_id,reg.tenant_id FROM discovery_brain_erasures q
     JOIN discovery_brain_registry reg USING(learner_id) WHERE q.retry_at<=now()
     ORDER BY q.retry_at,q.learner_id LIMIT least(greatest(coalesce(batch,1),1),32) LOOP
    BEGIN
      PERFORM erase_discovery_brain(job.tenant_id,job.learner_id,NULL);
      cleared:=cleared+1;
    EXCEPTION WHEN OTHERS THEN
      UPDATE discovery_brain_erasures SET attempts=attempts+1,last_error_code=SQLSTATE,
        retry_at=now()+make_interval(secs=>least(3600,5*(1<<least(attempts,9)))) WHERE learner_id=job.learner_id;
    END;
  END LOOP;
  RETURN cleared;
END $$;
--> statement-breakpoint
CREATE FUNCTION erase_discovery_child_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM erase_discovery_brain(OLD.tenant_id,OLD.id,NULL);
  RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_erase_child BEFORE DELETE ON learners FOR EACH ROW EXECUTE FUNCTION erase_discovery_child_trigger();
--> statement-breakpoint
CREATE FUNCTION erase_withdrawn_discovery_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE child record;
BEGIN
  IF NEW.consent_type='child_data_collection' AND (NOT NEW.granted OR NEW.revoked_at IS NOT NULL) THEN
    FOR child IN SELECT l.id,l.tenant_id FROM learners l JOIN discovery_brain_registry reg ON reg.learner_id=l.id
      WHERE NEW.subject_id IN(l.id,l.user_id) AND NOT reg.erased LOOP
      IF NOT discovery_has_consent(child.tenant_id,child.id) THEN
        BEGIN
          PERFORM erase_discovery_brain(child.tenant_id,child.id,NEW.actor_id);
        EXCEPTION WHEN OTHERS THEN
          -- A retention dependency must never abort the guardian's consent withdrawal.
          -- Block all serving immediately; the worker retries physical removal.
          UPDATE discovery_brain_registry SET erased=true,candidate_revision_id=NULL,active_revision_id=NULL,legacy_revision_id=NULL WHERE learner_id=child.id;
          INSERT INTO discovery_brain_erasures(learner_id,last_error_code) VALUES(child.id,SQLSTATE)
            ON CONFLICT(learner_id) DO UPDATE SET last_error_code=EXCLUDED.last_error_code,retry_at=now();
        END;
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_consent_withdrawal AFTER INSERT OR UPDATE ON consents
  FOR EACH ROW EXECUTE FUNCTION erase_withdrawn_discovery_trigger();
--> statement-breakpoint
-- Covers legacy lesson/session writers too. A slow generation cannot commit an old
-- pin after approval or withdrawal wins. Completed sessions remain historical evidence.
CREATE FUNCTION discovery_session_release_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE gate record;
BEGIN
  IF NEW.content_type='ASSESSMENT' OR NEW.status='ABANDONED' THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM discovery_brain_registry WHERE learner_id=NEW.learner_id) THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'),hashtext(NEW.learner_id::text));
  PERFORM pg_advisory_xact_lock(hashtext('adaptive_profile:'||NEW.learner_id::text));
  SELECT * INTO gate FROM discovery_brain_gate(NEW.tenant_id,NEW.learner_id);
  IF gate.active_revision_id IS NULL OR NEW.profile_revision_id IS DISTINCT FROM gate.active_revision_id
    OR NEW.brain_state_id IS DISTINCT FROM gate.brain_id::text
    OR (NEW.session_data ? 'lessonShell' AND NEW.session_data#>>'{lessonShell,governingProfileRevisionId}' IS DISTINCT FROM gate.active_revision_id::text)
    THEN RAISE EXCEPTION 'session no longer matches approved discovery profile' USING ERRCODE='40001'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_session_release BEFORE INSERT OR UPDATE OF status,session_data,profile_revision_id,brain_state_id
  ON lesson_sessions FOR EACH ROW EXECUTE FUNCTION discovery_session_release_guard();
