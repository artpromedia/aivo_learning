CREATE TABLE "consents" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"guardian_id" text NOT NULL,
	"scope" text DEFAULT 'ai_tutoring,data_processing' NOT NULL,
	"method" text DEFAULT 'district_authority' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"evidence_ref" text DEFAULT '' NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_subject_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"kind" text NOT NULL,
	"requested_by" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "consent_learner_idx" ON "consents" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "dsr_learner_idx" ON "data_subject_requests" USING btree ("tenant_id","learner_id");