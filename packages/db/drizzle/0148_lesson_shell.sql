-- Adaptive lesson shell: durable per-step event log + one-payload session
-- summaries (specs/05). Additive only — existing lesson_sessions rows and
-- learner progress are untouched; the shell's script + state live in
-- lesson_sessions.session_data (jsonb) which needs no schema change.

CREATE TABLE IF NOT EXISTS "lesson_shell_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "tutor_slug" text NOT NULL,
  "event_type" text NOT NULL,
  "step_id" text,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "client_event_id" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_shell_events_session_idx"
  ON "lesson_shell_events" ("lesson_session_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_shell_events_learner_idx"
  ON "lesson_shell_events" ("learner_id", "tenant_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_shell_events_type_idx"
  ON "lesson_shell_events" ("event_type", "created_at");
--> statement-breakpoint
-- Retry-safe event logging: the same client event may be POSTed more than
-- once (offline queue replay); one row per (session, client_event_id).
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_shell_events_client_evt_uq"
  ON "lesson_shell_events" ("lesson_session_id", "client_event_id")
  WHERE "client_event_id" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_session_summaries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "tutor_slug" text NOT NULL,
  "subject" text NOT NULL,
  "skill_code" text NOT NULL,
  "completed" boolean DEFAULT true NOT NULL,
  "summary" jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_session_summaries_session_uq"
  ON "lesson_session_summaries" ("lesson_session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_session_summaries_learner_idx"
  ON "lesson_session_summaries" ("learner_id", "tenant_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_session_summaries_tutor_idx"
  ON "lesson_session_summaries" ("tutor_slug", "created_at");
