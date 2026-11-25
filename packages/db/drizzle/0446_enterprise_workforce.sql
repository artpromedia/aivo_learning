-- Interactive OIDC challenges are scoped to the original login and active assignment.
CREATE TABLE workforce_action_challenges (
  state uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES workforce_sessions(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES workforce_assignments(id),
  epoch integer NOT NULL, action_hash text NOT NULL CHECK (action_hash ~ '^[a-f0-9]{64}$'),
  verifier text NOT NULL, nonce text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '4 minutes'
);
--> statement-breakpoint
CREATE INDEX workforce_action_challenges_expiry ON workforce_action_challenges(expires_at);
--> statement-breakpoint
-- A schedule releases a reference in the owner's console. Fetching data still requires a fresh login.
CREATE TABLE wf_report_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  assignment_id uuid NOT NULL REFERENCES workforce_assignments(id),
  epoch integer NOT NULL, role_id text NOT NULL, report_id text NOT NULL, scope_key text NOT NULL,
  reporting_zone text NOT NULL, filters jsonb NOT NULL, definition_version text NOT NULL,
  frequency text NOT NULL CHECK(frequency IN ('daily','weekly')), enabled boolean NOT NULL DEFAULT true,
  next_due timestamptz NOT NULL, last_run uuid REFERENCES wf_report_runs(id), last_publication uuid REFERENCES wf_report_publications(id),
  state text NOT NULL DEFAULT 'scheduled', revision integer NOT NULL DEFAULT 1,
  UNIQUE(owner_id,assignment_id,epoch,report_id,scope_key,reporting_zone,filters,definition_version)
);
--> statement-breakpoint
CREATE INDEX wf_report_due ON wf_report_subscriptions(next_due) WHERE enabled;
--> statement-breakpoint
CREATE TABLE workforce_runtime_policy (
  environment text NOT NULL, kind text NOT NULL CHECK (kind IN ('modelOversight','integrations')),
  target text NOT NULL, held boolean NOT NULL, revision integer NOT NULL CHECK (revision>0),
  PRIMARY KEY(environment,kind,target)
);
--> statement-breakpoint
CREATE TABLE workforce_policy_changes (
  action_id uuid PRIMARY KEY REFERENCES workforce_actions(id),
  environment text NOT NULL, kind text NOT NULL, target text NOT NULL,
  expected_revision integer NOT NULL, held boolean NOT NULL, reason text NOT NULL,
  UNIQUE(action_id,environment,kind,target)
);
--> statement-breakpoint
CREATE TRIGGER immutable_workforce_policy_change BEFORE UPDATE OR DELETE ON workforce_policy_changes
  FOR EACH ROW EXECUTE FUNCTION wf_report_frozen();
--> statement-breakpoint
CREATE TABLE wf_hosted_spend_policy (
  tenant_id varchar(255) PRIMARY KEY, book_key text NOT NULL CHECK(book_key LIKE 'book:%'),
  daily_cap_cents integer NOT NULL CHECK(daily_cap_cents>=0), valid_until timestamptz NOT NULL
);
--> statement-breakpoint
-- The source owner certifies a per-attempt upper bound for the indicated input/output limits, including provider overhead.
CREATE TABLE wf_provider_price_bounds (
  model text PRIMARY KEY, max_input_bytes integer NOT NULL CHECK(max_input_bytes>0),
  max_output_tokens integer NOT NULL CHECK(max_output_tokens>0), max_cost_cents integer NOT NULL CHECK(max_cost_cents>0),
  valid_until timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE wf_hosted_reservations (
  id uuid PRIMARY KEY, tenant_id varchar(255) NOT NULL, day date NOT NULL, model text NOT NULL,
  reserved_cents integer NOT NULL CHECK(reserved_cents>0), actual_cents integer CHECK(actual_cents>=0),
  opened_at timestamptz NOT NULL DEFAULT clock_timestamp(), settled_at timestamptz
);
--> statement-breakpoint
CREATE INDEX wf_open_reservations ON wf_hosted_reservations(tenant_id,day) WHERE settled_at IS NULL;
--> statement-breakpoint
CREATE FUNCTION wf_reserve_hosted(attempt uuid,tenant varchar,model_ref text,input_bytes integer,output_tokens integer,legacy_cap integer)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE b wf_provider_price_bounds; p wf_hosted_spend_policy; d date:=(clock_timestamp() AT TIME ZONE 'UTC')::date; used bigint; held bigint;
BEGIN
  IF tenant IS NULL OR length(tenant)=0 OR input_bytes IS NULL OR input_bytes<0 OR output_tokens IS NULL OR output_tokens<1 OR legacy_cap IS NULL OR legacy_cap<0
    THEN RAISE EXCEPTION 'invalid reservation'; END IF;
  SELECT * INTO STRICT p FROM wf_hosted_spend_policy WHERE tenant_id=tenant AND valid_until>clock_timestamp() FOR SHARE;
  SELECT * INTO STRICT b FROM wf_provider_price_bounds WHERE model=model_ref AND valid_until>clock_timestamp() FOR SHARE;
  IF input_bytes>b.max_input_bytes OR output_tokens>b.max_output_tokens THEN RAISE EXCEPTION 'outside priced input'; END IF;
  INSERT INTO ai_tenant_budget_ledger(day,tenant_id) VALUES(d,tenant) ON CONFLICT DO NOTHING;
  SELECT spend_cents INTO STRICT used FROM ai_tenant_budget_ledger WHERE day=d AND tenant_id=tenant FOR UPDATE;
  SELECT coalesce(sum(reserved_cents),0) INTO held FROM wf_hosted_reservations WHERE tenant_id=tenant AND day=d AND settled_at IS NULL;
  IF used+held+b.max_cost_cents>least(p.daily_cap_cents,legacy_cap) THEN RETURN 0; END IF;
  INSERT INTO wf_hosted_reservations(id,tenant_id,day,model,reserved_cents) VALUES(attempt,tenant,d,model_ref,b.max_cost_cents);
  RETURN b.max_cost_cents;
END $$;
--> statement-breakpoint
CREATE FUNCTION wf_settle_hosted(attempt uuid,actual integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE r wf_hosted_reservations; charge integer;
BEGIN
  SELECT * INTO STRICT r FROM wf_hosted_reservations WHERE id=attempt FOR UPDATE;
  IF actual<0 THEN RAISE EXCEPTION 'invalid settlement'; END IF;
  charge:=coalesce(actual,r.reserved_cents);
  IF r.settled_at IS NOT NULL THEN
    IF r.actual_cents<>charge THEN RAISE EXCEPTION 'settlement conflict'; END IF;
    RETURN charge;
  END IF;
  UPDATE ai_tenant_budget_ledger SET spend_cents=spend_cents+charge,completion_count=completion_count+1,updated_at=clock_timestamp()
    WHERE day=r.day AND tenant_id=r.tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ledger requires reconciliation'; END IF;
  UPDATE wf_hosted_reservations SET actual_cents=charge,settled_at=clock_timestamp() WHERE id=r.id;
  RETURN charge;
END $$;
--> statement-breakpoint
CREATE TABLE workforce_directory_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), issuer text NOT NULL, external_id text NOT NULL,
  user_name text NOT NULL, active boolean NOT NULL, revision integer NOT NULL DEFAULT 1,
  UNIQUE(issuer,external_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX wf_directory_username ON workforce_directory_users(issuer,lower(user_name));
--> statement-breakpoint
CREATE TABLE workforce_directory_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), issuer text NOT NULL, external_id text NOT NULL,
  display_name text NOT NULL, revision integer NOT NULL DEFAULT 1, UNIQUE(issuer,external_id)
);
--> statement-breakpoint
CREATE TABLE workforce_directory_members (
  group_id uuid NOT NULL REFERENCES workforce_directory_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES workforce_directory_users(id) ON DELETE CASCADE, PRIMARY KEY(group_id,user_id)
);
