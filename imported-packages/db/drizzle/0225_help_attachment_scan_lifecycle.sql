-- Help Center attachment scan lifecycle (WS8). Platform-DB copy of the
-- help-center app migration 0003_help_attachment_scan_lifecycle.sql — both
-- sides apply idempotently (IF NOT EXISTS throughout).
--
-- scan_status moves from the fail-open "unscanned" vocabulary to a quarantine
-- model: pending_scan | clean | infected | scan_failed (legacy 'unscanned'
-- rows are normalized to pending_scan on read and rescanned by maintenance).
-- scan_attempts + last_scan_at drive the async rescan retry: opportunistic
-- sweeps and the protected maintenance endpoint rescan pending rows, marking
-- clean / infected (object deleted) / scan_failed after the attempt cap.

ALTER TABLE "help_support_attachments" ADD COLUMN IF NOT EXISTS "scan_attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "help_support_attachments" ADD COLUMN IF NOT EXISTS "last_scan_at" timestamptz;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "help_support_attachments_scan_status_idx" ON "help_support_attachments" ("scan_status");
