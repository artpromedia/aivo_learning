-- =============================================================================
-- Help Center — support-request attachments (Finding B / D-06).
-- Mirrors packages/db/src/schema/help-center.ts (helpSupportAttachments).
-- Bytes live in object storage under storage_key — never in rows. request_id
-- stays NULL until the owning request is created; unassociated rows expire at
-- expires_at and are swept together with their stored object.
-- Safe to run repeatedly: IF NOT EXISTS guards throughout.
-- =============================================================================

CREATE TABLE IF NOT EXISTS help_support_attachments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          varchar(256) NOT NULL,
  size_bytes    integer NOT NULL,
  content_type  varchar(128) NOT NULL,
  sha256        varchar(64) NOT NULL,
  storage_key   varchar(512) NOT NULL,
  scan_status   varchar(16) NOT NULL DEFAULT 'unscanned',
  request_id    varchar(32),
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz
);
CREATE INDEX IF NOT EXISTS help_support_attachments_request_idx ON help_support_attachments (request_id);
CREATE INDEX IF NOT EXISTS help_support_attachments_expires_idx ON help_support_attachments (expires_at);
