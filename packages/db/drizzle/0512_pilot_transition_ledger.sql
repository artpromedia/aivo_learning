-- B10d. Additive only. Do not backfill from a plan name or coupon prefix.
-- Rollback: turn off the control-plane gate. Preserve this audit ledger.
CREATE TABLE pilot_transition_ledger (
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  operation_id uuid NOT NULL UNIQUE,
  actor_id uuid NOT NULL,
  request_key text NOT NULL,
  request_digest text NOT NULL CHECK (request_digest ~ '^[a-f0-9]{64}$'),
  source_version text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('converted', 'ended')),
  order_id uuid UNIQUE REFERENCES sales_orders(id),
  receipt jsonb NOT NULL CHECK (jsonb_typeof(receipt) = 'object'),
  decided_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, subscription_id),
  UNIQUE (actor_id, request_key),
  CHECK ((decision = 'converted') = (order_id IS NOT NULL))
);
