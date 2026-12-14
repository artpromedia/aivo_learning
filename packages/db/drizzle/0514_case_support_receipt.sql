-- Forward-only. New governance events only. Never infer links from old reason
-- text. Rollback disables entry and drains accepted operations, preserving rows.
CREATE TABLE support_case_session_receipts (
  operation_id varchar(128) PRIMARY KEY REFERENCES operation_receipts(operation_id),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  case_id uuid NOT NULL REFERENCES support_tickets(id),
  session_id uuid NOT NULL REFERENCES impersonation_sessions(id),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE INDEX support_case_session_receipts_history
  ON support_case_session_receipts(tenant_id, case_id, recorded_at DESC, operation_id DESC);
--> statement-breakpoint
CREATE FUNCTION enforce_support_case_session_receipt() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'immutable support session receipt' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM support_tickets t JOIN impersonation_sessions s
    ON s.justification_ticket_id=t.id::text AND s.tenant_id=t.tenant_id AND s.subject_id=t.user_id
    JOIN operation_receipts r ON r.tenant_id=t.tenant_id AND r.actor_id=s.actor_id::text
    WHERE t.id=NEW.case_id AND s.id=NEW.session_id AND t.tenant_id=NEW.tenant_id
      AND r.operation_id=NEW.operation_id AND r.action_key IN ('impersonation.start','impersonation.stop')
      AND s.allow_writes=false FOR SHARE OF s,t,r;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'unmatched support session receipt' USING ERRCODE='23514';
  END IF;
  NEW.recorded_at := clock_timestamp();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER support_case_session_receipt_guard BEFORE INSERT OR UPDATE OR DELETE
  ON support_case_session_receipts FOR EACH ROW EXECUTE FUNCTION enforce_support_case_session_receipt();
