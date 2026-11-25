-- Run the retention check before the first schema change, including in nontransactional runners.
-- Applied or pending configuration change terms are workforce evidence: archive them first.
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM workforce_config_changes) OR EXISTS(SELECT 1 FROM workforce_config_idempotency WHERE expires_at>now())
  THEN RAISE EXCEPTION 'Archive workforce configuration change records before rollback'; END IF;
END $$;
--> statement-breakpoint
DROP TABLE workforce_config_idempotency;
--> statement-breakpoint
DROP TRIGGER IF EXISTS immutable_workforce_config_change ON workforce_config_changes;
--> statement-breakpoint
DROP FUNCTION IF EXISTS wf_config_change_frozen();
--> statement-breakpoint
DROP TABLE workforce_config_changes;
