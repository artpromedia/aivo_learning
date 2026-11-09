CREATE TABLE "web_lesson_shell_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"tutor_slug" text NOT NULL,
	"tutor_sku" text,
	"subject" text DEFAULT '' NOT NULL,
	"mode" text DEFAULT 'lesson' NOT NULL,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"session_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"active_seconds" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "web_lesson_shell_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"session_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"tutor_slug" text DEFAULT '' NOT NULL,
	"event_type" text NOT NULL,
	"step_id" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"client_event_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "web_lesson_shell_summaries" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"session_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"tutor_slug" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"skill_code" text DEFAULT '' NOT NULL,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "web_lesson_shell_session_learner_idx" ON "web_lesson_shell_sessions" USING btree ("tenant_id","learner_id","tutor_slug","status");
--> statement-breakpoint
CREATE INDEX "web_lesson_shell_event_session_idx" ON "web_lesson_shell_events" USING btree ("session_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "web_lesson_shell_event_dedupe_idx" ON "web_lesson_shell_events" USING btree ("session_id","client_event_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "web_lesson_shell_summary_session_idx" ON "web_lesson_shell_summaries" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "web_lesson_shell_summary_learner_idx" ON "web_lesson_shell_summaries" USING btree ("tenant_id","learner_id");
