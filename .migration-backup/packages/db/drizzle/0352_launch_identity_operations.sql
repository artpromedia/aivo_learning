-- Canonical learner creation receipts contain subject data; identity owns
-- export/erasure. ON DELETE CASCADE prevents replay resurrecting a child.
ALTER TABLE learners ADD COLUMN IF NOT EXISTS reported_iep_status varchar(24);
ALTER TABLE learners ADD COLUMN IF NOT EXISTS support_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE consent_records ADD COLUMN IF NOT EXISTS expires_at timestamp;
CREATE TABLE learner_provision_operations (
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  actor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  operation_hash varchar(64) NOT NULL,
  body_hash varchar(64) NOT NULL,
  learner_id uuid NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  status_code integer NOT NULL CHECK (status_code BETWEEN 200 AND 299),
  response_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id, actor_id, operation_hash)
);
CREATE INDEX learner_provision_operations_learner_idx ON learner_provision_operations(learner_id);
ALTER TABLE learner_provision_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY learner_provision_operations_tenant ON learner_provision_operations
  USING(tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK(tenant_id::text = current_setting('app.tenant_id', true));
CREATE TABLE auth_request_buckets (
  purpose varchar(40) NOT NULL,
  subject_hash varchar(64) NOT NULL,
  window_start bigint NOT NULL,
  attempts integer NOT NULL CHECK(attempts > 0),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(purpose,subject_hash,window_start)
);
CREATE INDEX auth_request_buckets_expiry_idx ON auth_request_buckets(expires_at);
