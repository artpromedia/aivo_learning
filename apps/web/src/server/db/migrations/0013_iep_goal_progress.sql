CREATE TABLE "iep_goal_progress" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"goal_id" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"value" integer DEFAULT 0 NOT NULL,
	"weight" real DEFAULT 1 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "iep_goal_progress_idx" ON "iep_goal_progress" USING btree ("tenant_id","goal_id");
