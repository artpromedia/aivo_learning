-- Durable DSAR export artifacts (PR3-P1-08): encrypted private storage ref,
-- manifest + checksums, single-use expiring download auth, erasure linkage.
CREATE TABLE IF NOT EXISTS "dsar_export_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "dsar_id" uuid,
  "tenant_id" uuid,
  "subject_id" uuid NOT NULL,
  "subject_type" varchar(24) DEFAULT 'learner' NOT NULL,
  "regulation" varchar(16) DEFAULT 'gdpr' NOT NULL,
  "scope" jsonb DEFAULT '{}'::jsonb,
  "status" varchar(24) DEFAULT 'queued' NOT NULL,
  "manifest" jsonb DEFAULT '{}'::jsonb,
  "checksum" varchar(64),
  "storage_ref" text,
  "size_bytes" integer,
  "download_token_hash" varchar(64),
  "download_expires_at" timestamp,
  "downloaded_at" timestamp,
  "error" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "completed_at" timestamp
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dsar_export_artifacts_dsar" ON "dsar_export_artifacts" ("dsar_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dsar_export_artifacts_subject" ON "dsar_export_artifacts" ("subject_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dsar_export_artifacts_status" ON "dsar_export_artifacts" ("status");
