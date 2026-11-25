-- Opt-in workforce authority. No grants, roles, subjects or scopes are inferred from legacy data.
CREATE TABLE workforce_identities (
  staff_id uuid PRIMARY KEY REFERENCES users(id),
  issuer text NOT NULL CHECK (issuer LIKE 'https://%'),
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
  epoch integer NOT NULL DEFAULT 1 CHECK(epoch > 0),
  enabled boolean NOT NULL DEFAULT true,
  verified_at timestamptz NOT NULL,
  UNIQUE(issuer,subject)
);
--> statement-breakpoint
CREATE TABLE workforce_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  role_id text NOT NULL CHECK (role_id IN ('sys','sales','marketing','support','finance','audit','ops','privacy')),
  kind text NOT NULL CHECK(kind IN ('permanent','temporary','emergency')),
  scope_keys text[] NOT NULL CHECK (cardinality(scope_keys)>0 AND array_position(scope_keys,NULL) IS NULL AND NOT ('*'=ANY(scope_keys))),
  permissions text[] NOT NULL CHECK(cardinality(permissions)>0 AND array_position(permissions,NULL) IS NULL),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  revoked_at timestamptz,
  revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  approved_action uuid,
  incident_id uuid REFERENCES security_incidents(id),
  CHECK (ends_at IS NULL OR ends_at>starts_at),
  CHECK(kind='permanent' OR (ends_at IS NOT NULL AND ends_at<=starts_at+CASE kind WHEN 'emergency' THEN interval '30 minutes' ELSE interval '8 hours' END)),
  UNIQUE (id,staff_id)
);
--> statement-breakpoint
CREATE INDEX workforce_assignments_current ON workforce_assignments(staff_id) WHERE revoked_at IS NULL;
--> statement-breakpoint
CREATE TABLE workforce_sessions (
  id uuid PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  assignment_id uuid NOT NULL,
  epoch integer NOT NULL,
  mfa_at timestamptz NOT NULL,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  FOREIGN KEY(assignment_id,staff_id) REFERENCES workforce_assignments(id,staff_id)
);
--> statement-breakpoint
CREATE TABLE workforce_sso_assertions (
  assertion_hash text PRIMARY KEY CHECK (assertion_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE workforce_stepups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES workforce_sessions(id) ON DELETE CASCADE,
  epoch integer NOT NULL,
  bound_hash text NOT NULL CHECK(bound_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);
--> statement-breakpoint
CREATE TABLE workforce_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  maker_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  maker_assignment uuid NOT NULL,
  maker_epoch integer NOT NULL,
  maker_ability text NOT NULL,
  beneficiary_id uuid,
  kind text NOT NULL,
  scope_key text NOT NULL,
  payload_hash text NOT NULL CHECK(payload_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  decision text CHECK (decision IN ('approve','deny')),
  reviewer_id uuid REFERENCES workforce_identities(staff_id),
  reviewer_assignment uuid,
  reviewer_epoch integer,
  decided_at timestamptz,
  decision_reason text,
  consumed_at timestamptz,
  revision integer NOT NULL DEFAULT 1,
  CHECK(maker_id IS DISTINCT FROM beneficiary_id),
  CHECK(reviewer_id IS NULL OR (reviewer_id<>maker_id AND reviewer_id IS DISTINCT FROM beneficiary_id))
);
--> statement-breakpoint
CREATE TABLE workforce_access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester uuid NOT NULL REFERENCES workforce_identities(staff_id),
  beneficiary uuid NOT NULL REFERENCES workforce_identities(staff_id),
  payload jsonb NOT NULL,
  action_id uuid UNIQUE REFERENCES workforce_actions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE workforce_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_by uuid NOT NULL REFERENCES workforce_identities(staff_id),
  scope_key text NOT NULL, as_of timestamptz NOT NULL, due_at timestamptz NOT NULL CHECK(due_at>as_of),
  reviewers uuid[] NOT NULL, snapshot_hash text NOT NULL, UNIQUE(scope_key,as_of)
);
--> statement-breakpoint
CREATE TABLE workforce_review_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES workforce_reviews(id),
  assignment_id uuid NOT NULL REFERENCES workforce_assignments(id), staff_id uuid NOT NULL,
  snapshot jsonb NOT NULL, revision integer NOT NULL DEFAULT 1,
  disposition text CHECK(disposition IN ('retain','revoke','reduce','escalate')), reason_code text,
  decided_by uuid REFERENCES workforce_identities(staff_id), UNIQUE(campaign_id,assignment_id),
  CHECK(decided_by IS NULL OR decided_by<>staff_id)
);
--> statement-breakpoint
CREATE FUNCTION wf_ms(timestamptz) RETURNS bigint LANGUAGE sql IMMUTABLE STRICT
AS $$ SELECT floor(extract(epoch FROM $1)*1000)::bigint $$;
--> statement-breakpoint
-- SHARE locks persist until the caller completes its operation/disclosure. Revocation
-- serializes against these locks. Workers do not extend the interactive idle timeout.
CREATE FUNCTION workforce_context(actor uuid, sid uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE AS $$
DECLARE ctx jsonb;
BEGIN
 SELECT jsonb_build_object(
  'principal', jsonb_build_object('realm','workforce','staffId',i.staff_id,'sessionId',s.id,
    'assignmentId',a.id,'epoch',s.epoch,'policyVersion','workforce.v1','authenticatedAtMs',wf_ms(b.authenticated_at),
    'lastActiveAtMs',wf_ms(s.last_active_at),'expiresAtMs',wf_ms(least(b.expires_at,b.authenticated_at+interval '8 hours')),
    'mfaAtMs',wf_ms(s.mfa_at),'phishingResistant',true,'active',true),
  'assignment',jsonb_build_object('id',a.id,'staffId',a.staff_id,'role',a.role_id,'currentEpoch',i.epoch,
    'policyVersion','workforce.v1','active',true,'startsAtMs',wf_ms(a.starts_at),'expiresAtMs',wf_ms(a.ends_at),
    'kind',a.kind,'scopeKeys',to_jsonb(a.scope_keys),'permissions',to_jsonb(a.permissions)),
  'scopeKeys',to_jsonb(a.scope_keys)) INTO ctx
 FROM workforce_sessions s JOIN sessions b ON b.id=s.id AND b.user_id=s.staff_id
 JOIN workforce_identities i ON i.staff_id=s.staff_id JOIN users u ON u.id=i.staff_id
 JOIN workforce_assignments a ON a.id=s.assignment_id AND a.staff_id=i.staff_id
 WHERE s.id=sid AND s.staff_id=actor AND b.provider='workforce-sso' AND i.enabled AND u.deactivated_at IS NULL AND u.role::text IN ('PLATFORM_ADMIN','SALES','MARKETING','CUSTOMER_CARE','SUPPORT','FINANCE','DEVOPS','ENGINEERING','SECURITY')
 AND b.expires_at>clock_timestamp() AND s.ended_at IS NULL AND s.epoch=i.epoch
 AND s.last_active_at>clock_timestamp()-interval '15 minutes' AND b.authenticated_at>clock_timestamp()-interval '8 hours'
 AND a.starts_at<=clock_timestamp() AND (a.ends_at IS NULL OR a.ends_at>clock_timestamp()) AND a.revoked_at IS NULL
 AND (a.kind<>'emergency' OR EXISTS(SELECT 1 FROM security_incidents n WHERE n.id=a.incident_id AND n.status='open' AND n.resolved_at IS NULL AND n.commander_user_id=i.staff_id FOR SHARE))
 FOR SHARE OF b,i,u,a,s;
 RETURN ctx;
END $$;
--> statement-breakpoint
CREATE FUNCTION wf_grant_live(actor uuid, assignment uuid, required_epoch integer, ability text, jurisdiction text) RETURNS boolean
LANGUAGE plpgsql VOLATILE AS $$
BEGIN
 PERFORM 1 FROM workforce_assignments a JOIN workforce_identities i ON i.staff_id=a.staff_id JOIN users u ON u.id=i.staff_id
 WHERE a.id=assignment AND a.staff_id=actor AND i.enabled AND i.epoch=required_epoch AND u.deactivated_at IS NULL AND u.role::text IN ('PLATFORM_ADMIN','SALES','MARKETING','CUSTOMER_CARE','SUPPORT','FINANCE','DEVOPS','ENGINEERING','SECURITY')
 AND a.starts_at<=clock_timestamp() AND (a.ends_at IS NULL OR a.ends_at>clock_timestamp()) AND a.revoked_at IS NULL
 AND a.kind<>'emergency' AND ability=ANY(a.permissions) AND jurisdiction=ANY(a.scope_keys)
 FOR SHARE OF a,i,u;
 RETURN FOUND;
END $$;
--> statement-breakpoint
CREATE FUNCTION wf_maker_ability(resource text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT resource||'.'||CASE WHEN resource IN ('modelOversight','content','retention','settings','integrations') THEN 'edit'
   WHEN resource='consentContacts' THEN 'export' ELSE 'create' END $$;
--> statement-breakpoint
CREATE FUNCTION wf_approval_role(resource text, r text, deciding boolean) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN resource='refunds' THEN r='finance' WHEN resource='consentContacts' THEN r='marketing'
 WHEN resource IN ('deletionRequests','privacyCases') THEN r='privacy' OR (deciding AND r='sys')
 WHEN resource IN ('content','modelOversight','announcements') THEN r='ops'
 WHEN resource IN ('assignments','emergency','roles','settings','integrations','featureFlags','retention') THEN r='sys'
 ELSE false END $$;
--> statement-breakpoint
CREATE FUNCTION wf_make_approval(maker uuid,sid uuid,beneficiary uuid,kind text,scope_key text,payload_hash text,expires_at timestamptz,ability text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE ctx jsonb; action_id uuid;
BEGIN
 ctx:=workforce_context(maker,sid);
 ability:=coalesce(ability,wf_maker_ability(kind));
 IF ctx IS NULL OR maker=beneficiary OR NOT wf_approval_role(kind,ctx#>>'{assignment,role}',false) OR
    NOT (ability=wf_maker_ability(kind) OR (kind IN ('assignments','roles') AND ability IN (kind||'.delete',kind||'.edit')) OR (kind='featureFlags' AND ability='featureFlags.edit')) OR
    NOT (ctx#>'{assignment,permissions}' ? ability) OR NOT (ctx->'scopeKeys' ? scope_key) OR
    ctx#>>'{assignment,kind}'='emergency' OR expires_at<=clock_timestamp() OR expires_at>clock_timestamp()+interval '8 hours'
 THEN RAISE EXCEPTION 'approval refused' USING ERRCODE='42501'; END IF;
 INSERT INTO workforce_actions(maker_id,maker_assignment,maker_epoch,maker_ability,beneficiary_id,kind,scope_key,payload_hash,expires_at)
 VALUES(maker,(ctx#>>'{assignment,id}')::uuid,(ctx#>>'{principal,epoch}')::int,ability,beneficiary,kind,scope_key,payload_hash,expires_at) RETURNING id INTO action_id;
 RETURN action_id;
END $$;
--> statement-breakpoint
CREATE FUNCTION wf_consume_stepup(actor uuid,sid uuid,handle uuid,hash text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE ctx jsonb;
BEGIN
 ctx:=workforce_context(actor,sid);
 UPDATE workforce_stepups SET consumed_at=clock_timestamp() WHERE id=handle AND staff_id=actor AND session_id=sid
 AND epoch=(ctx#>>'{principal,epoch}')::int AND bound_hash=hash AND consumed_at IS NULL AND expires_at>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'step-up required' USING ERRCODE='42501'; END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION wf_consume_approval(action_id uuid,executor uuid,sid uuid,kind text,scope_key text,payload_hash text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE act workforce_actions; ctx jsonb;
BEGIN
 SELECT * INTO act FROM workforce_actions WHERE id=action_id FOR UPDATE;
 ctx:=workforce_context(executor,sid);
 IF ctx IS NULL OR act.id IS NULL OR act.decision IS DISTINCT FROM 'approve' OR act.kind IS DISTINCT FROM kind
 OR act.scope_key IS DISTINCT FROM scope_key OR act.payload_hash IS DISTINCT FROM payload_hash OR act.consumed_at IS NOT NULL
 OR act.expires_at<=clock_timestamp() OR executor<>act.maker_id OR ctx#>>'{assignment,id}'<>act.maker_assignment::text
 OR NOT wf_grant_live(act.maker_id,act.maker_assignment,act.maker_epoch,act.maker_ability,scope_key)
 OR NOT wf_grant_live(act.reviewer_id,act.reviewer_assignment,act.reviewer_epoch,kind||'.approve',scope_key)
 THEN RAISE EXCEPTION 'approval not executable' USING ERRCODE='42501'; END IF;
 UPDATE workforce_actions SET consumed_at=clock_timestamp(),revision=revision+1 WHERE id=act.id;
END $$;
