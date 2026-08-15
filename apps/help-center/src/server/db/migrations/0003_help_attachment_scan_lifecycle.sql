-- =============================================================================
-- Help Center — attachment scan lifecycle (WS8).
-- Mirrors packages/db/drizzle/0225_help_attachment_scan_lifecycle.sql; the
-- standalone help-center container applies this copy idempotently on boot.
--
-- scan_status becomes a quarantine vocabulary: pending_scan | clean | infected
-- | scan_failed (legacy 'unscanned' rows are read as pending_scan and rescanned
-- by maintenance — no data rewrite needed). scan_attempts + last_scan_at drive
-- the async rescan retry loop.
-- Safe to run repeatedly: IF NOT EXISTS guards throughout.
-- =============================================================================

ALTER TABLE help_support_attachments ADD COLUMN IF NOT EXISTS scan_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE help_support_attachments ADD COLUMN IF NOT EXISTS last_scan_at timestamptz;
CREATE INDEX IF NOT EXISTS help_support_attachments_scan_status_idx ON help_support_attachments (scan_status);
