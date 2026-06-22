CREATE TABLE "moderation_cases" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text DEFAULT '' NOT NULL,
	"guardrail_key" text DEFAULT '' NOT NULL,
	"excerpt_redacted" text DEFAULT '' NOT NULL,
	"severity" text DEFAULT 'medium' NOT NULL,
	"decision" text DEFAULT 'pending' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"decided_by" text DEFAULT '' NOT NULL,
	"decided_at" timestamp with time zone,
	"appeal_status" text DEFAULT 'none' NOT NULL,
	"appeal_note" text DEFAULT '' NOT NULL,
	"appeal_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "moderation_case_idx" ON "moderation_cases" USING btree ("tenant_id","decision");
