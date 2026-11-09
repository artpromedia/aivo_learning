CREATE TABLE "learner_assessments" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"respondent_id" text NOT NULL,
	"respondent_role" text NOT NULL,
	"responses" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"completed_sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"submitted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "learner_assessment_respondent_idx" ON "learner_assessments" USING btree ("learner_id","respondent_id");
