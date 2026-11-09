CREATE TABLE "transition_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"student_age" integer DEFAULT 0 NOT NULL,
	"edu_goal" text DEFAULT '' NOT NULL,
	"employment_goal" text DEFAULT '' NOT NULL,
	"independent_goal" text DEFAULT '' NOT NULL,
	"independent_not_applicable" boolean DEFAULT false NOT NULL,
	"transition_assessment_on" boolean DEFAULT false NOT NULL,
	"student_invited" boolean DEFAULT false NOT NULL,
	"agency_invited" boolean DEFAULT false NOT NULL,
	"agency_consent" boolean DEFAULT false NOT NULL,
	"age_of_majority_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transition_activities" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"category" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"responsible_party" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"due_date" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transition_exit_outcomes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"exit_reason" text DEFAULT 'graduated' NOT NULL,
	"in_higher_ed" boolean DEFAULT false NOT NULL,
	"competitively_employed" boolean DEFAULT false NOT NULL,
	"other_engagement" boolean DEFAULT false NOT NULL,
	"surveyed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "transition_plan_learner_uq" ON "transition_plans" USING btree ("tenant_id","learner_id");
--> statement-breakpoint
CREATE INDEX "transition_activity_idx" ON "transition_activities" USING btree ("tenant_id","plan_id");
--> statement-breakpoint
CREATE INDEX "transition_exit_idx" ON "transition_exit_outcomes" USING btree ("tenant_id","learner_id");
