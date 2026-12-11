-- B10e. Keep bodies, addresses and payment instruments out of this table.
-- Rollback: stop accepting commands. Drain any authorized outbox work and
-- retain receipts and provider evidence. No existing invoice is modified.
CREATE TABLE billing_recovery_notices (
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  draft_id uuid NOT NULL DEFAULT gen_random_uuid(),
  draft_operation_id uuid NOT NULL UNIQUE,
  draft_actor_id uuid NOT NULL,
  draft_request_key text NOT NULL,
  draft_digest text NOT NULL CHECK (draft_digest ~ '^[a-f0-9]{64}$'),
  draft_receipt jsonb NOT NULL CHECK (jsonb_typeof(draft_receipt) = 'object'),
  template text NOT NULL,
  source_version text NOT NULL,
  contact_revision text NOT NULL,
  send_operation_id uuid UNIQUE,
  send_actor_id uuid,
  send_request_key text,
  send_digest text CHECK (send_digest ~ '^[a-f0-9]{64}$'),
  send_receipt jsonb,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','queued','sent','delivered','failed')),
  provider_event_id text UNIQUE,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, subscription_id, draft_id),
  UNIQUE (draft_actor_id, draft_request_key),
  UNIQUE (send_actor_id, send_request_key),
  CHECK ((state = 'draft' AND num_nonnulls(send_operation_id,send_actor_id,send_request_key,send_digest,send_receipt) = 0)
      OR (state <> 'draft' AND num_nonnulls(send_operation_id,send_actor_id,send_request_key,send_digest,send_receipt) = 5)),
  CHECK ((state = 'delivered') = (delivered_at IS NOT NULL)),
  CHECK (state <> 'delivered' OR provider_event_id IS NOT NULL)
);
CREATE INDEX billing_recovery_notices_pending ON billing_recovery_notices (updated_at, send_operation_id)
  WHERE state IN ('queued','sent');
CREATE UNIQUE INDEX billing_recovery_notices_one_active ON billing_recovery_notices (tenant_id, subscription_id)
  WHERE state IN ('draft','queued','sent');
