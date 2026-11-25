-- Receipts survive after the access token is invalidated. Preserve used state on rollback.
DO $$ BEGIN
  LOCK TABLE workforce_session_commands, workforce_suspension_events IN ACCESS EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM workforce_session_commands) OR EXISTS (SELECT 1 FROM workforce_suspension_events) THEN
    RAISE EXCEPTION 'Cannot remove retained workforce session revocation receipts';
  END IF;
  DROP TABLE workforce_session_commands, workforce_suspension_events;
  DROP INDEX workforce_sessions_owner_ref;
END $$;
