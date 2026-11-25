-- Governed platform configuration changes (staff route API064). The approval row in
-- workforce_actions binds the payload hash. This row freezes the exact terms an independent
-- reviewer inspects and the maker later executes. After insert, only the one-time receipt
-- columns can be written. Rollback is modelled as a change that restores a prior version.
CREATE TABLE workforce_config_changes (
  action_id uuid PRIMARY KEY REFERENCES workforce_actions(id),
  maker_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  domain varchar(64) NOT NULL CHECK (domain ~ '^[a-z][a-z0-9-]{0,63}$'),
  operation text NOT NULL CHECK (operation IN ('apply','rollback')),
  base_version integer NOT NULL CHECK (base_version >= 0),
  change_values jsonb CHECK (change_values IS NULL OR jsonb_typeof(change_values) = 'object'),
  to_version integer CHECK (to_version IS NULL OR to_version > 0),
  justification text NOT NULL CHECK (length(justification) BETWEEN 5 AND 500),
  change_ref varchar(64) NOT NULL CHECK (length(change_ref) BETWEEN 1 AND 64),
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[a-f0-9]{64}$'),
  proposed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  applied_version integer CHECK (applied_version IS NULL OR applied_version > 0),
  applied_at timestamptz,
  receipt jsonb CHECK (receipt IS NULL OR jsonb_typeof(receipt) = 'object'),
  CHECK ((operation = 'apply' AND change_values IS NOT NULL AND to_version IS NULL)
    OR (operation = 'rollback' AND change_values IS NULL AND to_version IS NOT NULL)),
  CHECK ((applied_version IS NULL) = (applied_at IS NULL) AND (applied_at IS NULL) = (receipt IS NULL))
);
--> statement-breakpoint
CREATE INDEX workforce_config_changes_domain ON workforce_config_changes(domain, proposed_at DESC);
--> statement-breakpoint
CREATE FUNCTION wf_config_change_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.applied_at IS NOT NULL OR NEW.applied_at IS NULL OR
     (to_jsonb(NEW) - ARRAY['applied_version','applied_at','receipt']) IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['applied_version','applied_at','receipt']) THEN
    RAISE EXCEPTION 'Configuration change terms are immutable' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER immutable_workforce_config_change BEFORE UPDATE OR DELETE ON workforce_config_changes
  FOR EACH ROW EXECUTE FUNCTION wf_config_change_frozen();
--> statement-breakpoint
-- Idempotency-Key snapshots for API064, scoped to the authenticated staff member. A replay
-- returns the committed response only when the request is byte-for-byte the same intent.
CREATE TABLE workforce_config_idempotency (
  maker_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  idempotency_key text NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9_.:-]{8,128}$'),
  request_hash text NOT NULL CHECK (request_hash ~ '^[a-f0-9]{64}$'),
  response_status integer NOT NULL CHECK (response_status BETWEEN 200 AND 299),
  response_body jsonb NOT NULL CHECK (jsonb_typeof(response_body) = 'object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (maker_id, idempotency_key)
);
--> statement-breakpoint
CREATE INDEX workforce_config_idempotency_expiry ON workforce_config_idempotency(expires_at);
