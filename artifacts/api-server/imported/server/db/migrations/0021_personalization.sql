CREATE TABLE "learner_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_text" text DEFAULT '' NOT NULL,
	"profile_hash" text DEFAULT '' NOT NULL,
	"facts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"built_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_interactions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"trace_id" text DEFAULT '' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"action" text DEFAULT '' NOT NULL,
	"model" text DEFAULT 'deterministic' NOT NULL,
	"source" text DEFAULT 'deterministic' NOT NULL,
	"system_text" text DEFAULT '' NOT NULL,
	"prompt_text" text DEFAULT '' NOT NULL,
	"completion_text" text DEFAULT '' NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"reward" real DEFAULT 0 NOT NULL,
	"mastery_before" real DEFAULT 0 NOT NULL,
	"mastery_after" real DEFAULT 0 NOT NULL,
	"accepted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "learner_profile_idx" ON "learner_profiles" USING btree ("tenant_id","learner_id");
--> statement-breakpoint
CREATE INDEX "learner_interaction_idx" ON "learner_interactions" USING btree ("tenant_id","learner_id");
