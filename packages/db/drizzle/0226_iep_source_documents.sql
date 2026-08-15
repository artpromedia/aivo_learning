-- Canonical IEP source documents (WS7) — assessment-svc owned. The durable
-- record of an uploaded IEP source file (PDF / image scan / text). Bytes live
-- in object storage under storage_key — NEVER in rows — and are stored only
-- after a mandatory clean malware verdict (fail-closed upload). Downloads
-- stream through authorized assessment-svc routes and require
-- scan_status='clean'; deleted_at + scan_status='deleted' tombstone a purged
-- document. retention_mode 'transient_delete' purges the object once the
-- ingestion review finalizes; 'retain_30d' keeps it until retain_until;
-- legal_hold suspends every deletion path.

CREATE TABLE IF NOT EXISTS "iep_source_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"learner_id" uuid NOT NULL,
	"uploaded_by" uuid,
	"file_name" varchar(255) NOT NULL,
	"mime_type" varchar(128) NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"storage_key" varchar(512) NOT NULL,
	"scan_status" varchar(16) DEFAULT 'pending_scan' NOT NULL,
	"scan_attempts" integer DEFAULT 0 NOT NULL,
	"last_scan_at" timestamptz,
	"extraction_status" varchar(16) DEFAULT 'pending' NOT NULL,
	"retention_mode" varchar(20) DEFAULT 'transient_delete' NOT NULL,
	"retain_until" timestamptz,
	"legal_hold" boolean DEFAULT false NOT NULL,
	"created_at" timestamptz DEFAULT now() NOT NULL,
	"deleted_at" timestamptz
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "iep_source_documents" ADD CONSTRAINT "iep_source_documents_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "iep_source_documents_tenant_learner_idx" ON "iep_source_documents" ("tenant_id","learner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "iep_source_documents_storage_key_uidx" ON "iep_source_documents" ("storage_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "iep_source_documents_scan_status_idx" ON "iep_source_documents" ("scan_status");
