-- Durable support access, policy-bound payment recovery and resumable privacy jobs.
ALTER TABLE impersonation_sessions ADD COLUMN consent_id uuid REFERENCES consent_records(id);
ALTER TABLE impersonation_sessions ADD COLUMN actor_auth_session_id text;
ALTER TABLE impersonation_sessions ADD COLUMN operation_hash varchar(64);
ALTER TABLE impersonation_sessions ADD COLUMN request_hash varchar(64);
CREATE UNIQUE INDEX impersonation_operation_unique ON impersonation_sessions(actor_id, operation_hash) WHERE operation_hash IS NOT NULL;
CREATE INDEX impersonation_consent_active_idx ON impersonation_sessions(consent_id) WHERE ended_at IS NULL;

CREATE TABLE billing_adjustment_policies (
 version varchar(80) PRIMARY KEY,
 policy_json jsonb NOT NULL,
 status varchar(16) NOT NULL CHECK(status IN ('draft','active','retired')),
 proposed_by uuid NOT NULL REFERENCES users(id),
 approved_by uuid REFERENCES users(id),
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status <> 'active' OR (approved_by IS NOT NULL AND approved_by <> proposed_by AND approved_at IS NOT NULL))
);
CREATE UNIQUE INDEX billing_adjustment_one_active ON billing_adjustment_policies(status) WHERE status = 'active';
CREATE TABLE billing_adjustment_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_id text NOT NULL UNIQUE,
 provider_object_id text NOT NULL,
 event_type text NOT NULL,
 event_created bigint NOT NULL,
 tenant_id uuid REFERENCES tenants(id),
 subscription_id uuid REFERENCES subscriptions(id),
 policy_version varchar(80) REFERENCES billing_adjustment_policies(version),
 status varchar(32) NOT NULL DEFAULT 'pending',
 expected_version varchar(32),
 decision_json jsonb,
 receipt_json jsonb,
 last_error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX billing_adjustment_pending_idx ON billing_adjustment_cases(status, created_at);
CREATE INDEX billing_adjustment_object_idx ON billing_adjustment_cases(provider_object_id, event_created DESC);

CREATE TABLE privacy_execution_policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 version text NOT NULL UNIQUE,
 manifest_json jsonb NOT NULL,
 manifest_hash varchar(64) NOT NULL,
 proposed_by uuid NOT NULL REFERENCES users(id),
 approved_by uuid REFERENCES users(id),
 approved_at timestamptz,
 revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(approved_by IS NULL OR approved_by <> proposed_by)
);
CREATE TABLE privacy_execution_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES tenants(id),
 subject_id uuid NOT NULL,
 operation varchar(16) NOT NULL CHECK(operation IN ('export','erase','retention')),
 policy_id uuid NOT NULL REFERENCES privacy_execution_policies(id),
 requested_by uuid NOT NULL REFERENCES users(id),
 operation_hash varchar(64) NOT NULL,
 request_hash varchar(64) NOT NULL,
 status varchar(16) NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','running','partial','blocked','complete','cancelled')),
 plan_json jsonb NOT NULL,
 checkpoint_json jsonb NOT NULL DEFAULT '{}',
 receipt_json jsonb,
 lease_token uuid,
 lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,requested_by,operation_hash)
);
CREATE INDEX privacy_execution_jobs_subject_idx ON privacy_execution_jobs(tenant_id,subject_id);
CREATE TABLE privacy_erasure_fences (
 tenant_id uuid NOT NULL REFERENCES tenants(id),
 subject_id uuid NOT NULL,
 job_id uuid NOT NULL REFERENCES privacy_execution_jobs(id),
 fenced_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,subject_id)
);
ALTER TABLE privacy_execution_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY privacy_execution_tenant ON privacy_execution_jobs USING(tenant_id::text=current_setting('app.tenant_id',true)) WITH CHECK(tenant_id::text=current_setting('app.tenant_id',true));
ALTER TABLE privacy_erasure_fences ENABLE ROW LEVEL SECURITY;
CREATE POLICY privacy_fence_tenant ON privacy_erasure_fences USING(tenant_id::text=current_setting('app.tenant_id',true)) WITH CHECK(tenant_id::text=current_setting('app.tenant_id',true));

-- Application workers cannot recreate a fenced subject through known scalar
-- or roster-array keys. Only the current, leased privacy job may anonymize
-- its rows. This also runs for delayed events and replay after a restore.
CREATE FUNCTION aivo_check_privacy_fence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE payload jsonb; candidate text; field text; owning_tenant text;
BEGIN
 payload := to_jsonb(NEW);
 owning_tenant := payload->>'tenant_id';
 FOR field IN SELECT unnest(CASE WHEN TG_TABLE_NAME IN ('users','learners') THEN ARRAY['id','learner_id','user_id','child_id','subject_id'] ELSE ARRAY['learner_id','user_id','child_id','subject_id'] END) LOOP
   candidate := payload->>field;
   IF candidate ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
     IF EXISTS(SELECT 1 FROM public.privacy_erasure_fences f WHERE f.subject_id=candidate::uuid AND (owning_tenant IS NULL OR f.tenant_id::text=owning_tenant)
       AND NOT EXISTS(SELECT 1 FROM public.privacy_execution_jobs j WHERE j.id=f.job_id AND j.status='running' AND j.lease_until>clock_timestamp() AND j.lease_token::text=current_setting('app.privacy_lease_token',true))) THEN
       RAISE EXCEPTION 'subject_erasure_fenced' USING ERRCODE='23514';
     END IF;
   END IF;
 END LOOP;
 IF jsonb_typeof(payload->'learner_ids')='array' THEN
   IF EXISTS(SELECT 1 FROM public.privacy_erasure_fences f WHERE (owning_tenant IS NULL OR f.tenant_id::text=owning_tenant) AND payload->'learner_ids' ? f.subject_id::text
      AND NOT EXISTS(SELECT 1 FROM public.privacy_execution_jobs j WHERE j.id=f.job_id AND j.status='running' AND j.lease_until>clock_timestamp() AND j.lease_token::text=current_setting('app.privacy_lease_token',true))) THEN
      RAISE EXCEPTION 'subject_erasure_fenced' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END $$;
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT DISTINCT c.table_schema,c.table_name FROM information_schema.columns c JOIN information_schema.tables tbl ON tbl.table_schema=c.table_schema AND tbl.table_name=c.table_name AND tbl.table_type='BASE TABLE'
   WHERE c.table_schema='public' AND (c.column_name IN ('learner_id','user_id','child_id','subject_id','learner_ids') OR (c.table_name IN ('users','learners') AND c.column_name='id'))
   AND c.table_name NOT IN ('audit_events','admin_audit_log','dsar_events','privacy_execution_jobs','privacy_erasure_fences')
 LOOP
   EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON %I.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',t.table_schema,t.table_name);
 END LOOP;
END $$;
