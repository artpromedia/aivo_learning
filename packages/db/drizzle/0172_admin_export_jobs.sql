-- Admin enterprise remediation packet A6 — asynchronous, policy-checked export
-- jobs for BOTH admin surfaces (surface='platform' cross-tenant, tenant_id
-- NULL; surface='customer' pinned to tenant_id). Downloads are single-use
-- hashed tokens (plaintext never stored) and every click appends to
-- "downloads".

CREATE TABLE IF NOT EXISTS "export_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"surface" varchar(16) NOT NULL,
	"dataset" varchar(64) NOT NULL,
	"tenant_id" uuid,
	"requested_by" varchar(128) NOT NULL,
	"requested_by_role" varchar(64) NOT NULL,
	"scope_summary" text NOT NULL,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"filters" text DEFAULT '' NOT NULL,
	"reason" text NOT NULL,
	"reference" varchar(255),
	"status" varchar(24) DEFAULT 'queued' NOT NULL,
	"row_count" integer,
	"size_bytes" integer,
	"checksum" varchar(128),
	"storage_ref" text,
	"error_class" varchar(64),
	"audit_ref" varchar(128),
	"policy_flagged" boolean DEFAULT false NOT NULL,
	"download_token_hash" varchar(64),
	"download_expires_at" timestamp,
	"downloads" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_export_jobs_tenant" ON "export_jobs" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_export_jobs_status" ON "export_jobs" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_export_jobs_requested_by" ON "export_jobs" ("requested_by");
