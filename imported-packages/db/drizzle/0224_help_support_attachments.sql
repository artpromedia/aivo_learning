-- Help Center support-request attachments (Finding B / D-06). Platform-DB
-- copy of the help-center app migration 0002_help_support_attachments.sql —
-- deployments that point the help center at the shared platform database get
-- the table from this journal; the standalone help-center container applies
-- its own copy idempotently (IF NOT EXISTS on both sides).
-- Bytes live in object storage under storage_key — never in rows.

CREATE TABLE IF NOT EXISTS "help_support_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(256) NOT NULL,
	"size_bytes" integer NOT NULL,
	"content_type" varchar(128) NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"storage_key" varchar(512) NOT NULL,
	"scan_status" varchar(16) DEFAULT 'unscanned' NOT NULL,
	"request_id" varchar(32),
	"created_at" timestamptz DEFAULT now() NOT NULL,
	"expires_at" timestamptz
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "help_support_attachments_request_idx" ON "help_support_attachments" ("request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "help_support_attachments_expires_idx" ON "help_support_attachments" ("expires_at");
