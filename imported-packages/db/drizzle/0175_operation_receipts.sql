-- Admin enterprise remediation packet A5 — durable operation receipts keyed by
-- operation id, with the truthful audit delivery status and the audit.failed
-- acknowledgement fields.

CREATE TABLE IF NOT EXISTS "operation_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation_id" varchar(128) NOT NULL,
	"tenant_id" uuid,
	"actor_id" varchar(128) NOT NULL,
	"actor_role" varchar(64) NOT NULL,
	"action_key" varchar(128) NOT NULL,
	"receipt" jsonb NOT NULL,
	"audit_status" varchar(16) DEFAULT 'pending' NOT NULL,
	"audit_ref" varchar(128),
	"break_glass" boolean DEFAULT false NOT NULL,
	"acked_by" varchar(128),
	"acked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "operation_receipts_operation_id_unique" UNIQUE("operation_id")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "operation_receipts" ADD CONSTRAINT "operation_receipts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_operation_receipts_tenant" ON "operation_receipts" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_operation_receipts_actor" ON "operation_receipts" ("actor_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_operation_receipts_action" ON "operation_receipts" ("action_key");
