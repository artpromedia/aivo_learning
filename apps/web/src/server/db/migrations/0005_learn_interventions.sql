CREATE TABLE "ef_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"title" text NOT NULL,
	"due_label" text DEFAULT '' NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slp_trials" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"target" text DEFAULT '' NOT NULL,
	"word" text DEFAULT '' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sel_checkins" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"emotion" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ef_plan_learner_idx" ON "ef_plans" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "slp_trial_learner_idx" ON "slp_trials" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "sel_checkin_learner_idx" ON "sel_checkins" USING btree ("tenant_id","learner_id");