-- Single-session operations retain an immutable response independently of the deleted credential.
CREATE TABLE workforce_session_commands (
  command_id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  session_ref uuid NOT NULL UNIQUE,
  idempotency_digest text NOT NULL CHECK(idempotency_digest ~ '^[0-9a-f]{64}$'),
  command_digest text NOT NULL CHECK(command_digest ~ '^[0-9a-f]{64}$'),
  revision text NOT NULL CHECK(revision ~ '^[0-9a-f]{64}$'),
  last_seen timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  receipt jsonb NOT NULL CHECK(jsonb_typeof(receipt)='object'),
  UNIQUE(actor_id,idempotency_digest)
);
--> statement-breakpoint
CREATE INDEX workforce_session_commands_owner ON workforce_session_commands(owner_id,session_ref);
--> statement-breakpoint
CREATE INDEX workforce_sessions_owner_ref ON workforce_sessions(staff_id,id);
--> statement-breakpoint
REVOKE ALL ON workforce_session_commands FROM PUBLIC;
--> statement-breakpoint
-- Workforce identity events are independent of the district SCIM credential store.
CREATE TABLE workforce_suspension_events (
  issuer_ref text NOT NULL CHECK(issuer_ref ~ '^[0-9a-f]{64}$'),
  event_ref uuid NOT NULL,
  event_digest text NOT NULL CHECK(event_digest ~ '^[0-9a-f]{64}$'),
  staff_id uuid,
  occurred_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  state text NOT NULL CHECK(state IN ('suspended','already_suspended','unmatched','superseded')),
  recovery_required boolean NOT NULL,
  PRIMARY KEY(issuer_ref,event_ref)
);
--> statement-breakpoint
REVOKE ALL ON workforce_suspension_events FROM PUBLIC;
