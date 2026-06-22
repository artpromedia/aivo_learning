-- P6 — DB-level WORM (Write-Once-Read-Many) enforcement for the audit log.
-- Defense in depth beneath the application hash-chain (core/audit.ts): even a bug or a compromised
-- app credential cannot UPDATE or DELETE a row in audit_events — the database itself rejects it.
-- Only INSERT (append) is permitted. A superuser with direct DB access can still DISABLE TRIGGER,
-- but that bypass is exactly what the hash-chain detects after the fact.
CREATE OR REPLACE FUNCTION audit_events_worm_guard() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only (WORM): % is not permitted', TG_OP
    USING ERRCODE = 'check_violation', HINT = 'audit rows are immutable; corrections are new appends';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS audit_events_worm ON audit_events;
--> statement-breakpoint
CREATE TRIGGER audit_events_worm
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION audit_events_worm_guard();
