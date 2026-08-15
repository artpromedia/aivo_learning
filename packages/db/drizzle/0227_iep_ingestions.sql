-- IEP ingestion review rows (WS7) — assessment-svc owned. Mirrors the
-- web-local review tables (apps/web/src/server/db/schema/iep.ts migration
-- 0005) so the accept/edit/reject review UX is preserved, BUT
-- source_document_id is a real FK to iep_source_documents — replacing the
-- legacy fabricated sourceRef "blob://" URIs that pointed at nothing. Only
-- extracted candidate text enters these rows (data minimization); the source
-- bytes stay in object storage behind iep_source_documents.

CREATE TABLE IF NOT EXISTS "iep_ingestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"learner_id" uuid NOT NULL,
	"source_document_id" uuid NOT NULL,
	"source_file_name" varchar(255) DEFAULT '' NOT NULL,
	"status" varchar(16) DEFAULT 'review' NOT NULL,
	"overall_confidence" integer DEFAULT 0 NOT NULL,
	"draft_profile_id" varchar(64) DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamptz DEFAULT now() NOT NULL,
	"updated_at" timestamptz DEFAULT now() NOT NULL,
	"completed_at" timestamptz
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "iep_ingestion_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"ingestion_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"text" text NOT NULL,
	"confidence" varchar(8) DEFAULT 'medium' NOT NULL,
	"smart" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"flag" text DEFAULT '' NOT NULL,
	"source_start" integer DEFAULT 0 NOT NULL,
	"source_end" integer DEFAULT 0 NOT NULL,
	"decision" varchar(12) DEFAULT 'pending' NOT NULL,
	"edited_text" text DEFAULT '' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamptz,
	"created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "iep_ingestions" ADD CONSTRAINT "iep_ingestions_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learners"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "iep_ingestions" ADD CONSTRAINT "iep_ingestions_source_document_id_iep_source_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "iep_source_documents"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "iep_ingestion_items" ADD CONSTRAINT "iep_ingestion_items_ingestion_id_iep_ingestions_id_fk" FOREIGN KEY ("ingestion_id") REFERENCES "iep_ingestions"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "iep_ingestions_tenant_learner_idx" ON "iep_ingestions" ("tenant_id","learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "iep_ingestions_source_document_idx" ON "iep_ingestions" ("source_document_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "iep_ingestion_items_ingestion_idx" ON "iep_ingestion_items" ("ingestion_id");
