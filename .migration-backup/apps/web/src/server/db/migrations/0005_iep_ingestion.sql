CREATE TABLE "iep_ingestions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"source_file_name" text DEFAULT '' NOT NULL,
	"source_ref" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'review' NOT NULL,
	"overall_confidence" integer DEFAULT 0 NOT NULL,
	"draft_profile_id" text DEFAULT '' NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "iep_ingestion_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"ingestion_id" text NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"confidence" text DEFAULT 'medium' NOT NULL,
	"smart" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"flag" text DEFAULT '' NOT NULL,
	"source_start" integer DEFAULT 0 NOT NULL,
	"source_end" integer DEFAULT 0 NOT NULL,
	"decision" text DEFAULT 'pending' NOT NULL,
	"edited_text" text DEFAULT '' NOT NULL,
	"decided_by" text DEFAULT '' NOT NULL,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "iep_ingestion_learner_idx" ON "iep_ingestions" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_ingestion_item_idx" ON "iep_ingestion_items" USING btree ("ingestion_id");