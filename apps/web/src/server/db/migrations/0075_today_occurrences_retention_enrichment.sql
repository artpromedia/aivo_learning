-- G1–G9 Web-local store upgrades:
--   * web_adaptive_task_occurrences (G2/G8): immutable Today task occurrence
--     bound to selected objective/content/assignment version, launched session,
--     and canonical completion receipt.
--   * web_learner_enrichment_progress (G9): optional post-completion activity
--     progress and saved position isolated from mastery and daily requirements.
--   * web_retention_checks / web_retention_events (G5): equivalent form version,
--     initial response, assistance, retry, anti-starvation spawned_next_cycle,
--     and transactional actor/check-scoped idempotency with payload_digest.
--   * web_learner_accessibility_prefs (G6): optimistic concurrency version.
--   * web_lesson_shell_sessions & scratch_pad_* (G2/G3/G7): occurrence binding
--     and handwriting attempt-receipt columns mirroring learning-svc.
CREATE TABLE IF NOT EXISTS "web_adaptive_task_occurrences" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "plan_id" text NOT NULL,
  "civil_day" text NOT NULL,
  "time_zone" text DEFAULT 'UTC' NOT NULL,
  "slot_key" text NOT NULL,
  "item_id" text NOT NULL,
  "category" text DEFAULT 'selected' NOT NULL,
  "target_kind" text NOT NULL,
  "tutor_slug" text,
  "objective_id" text,
  "graph_skill_id" text,
  "content_version" text,
  "assignment_id" text,
  "assignment_version" integer,
  "evidence_mode" text DEFAULT 'scored' NOT NULL,
  "state" text DEFAULT 'ready' NOT NULL,
  "launched_session_id" text,
  "completion_id" text,
  "offline_grant_id" text,
  "duration_minutes" integer DEFAULT 10 NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_adaptive_task_occ_slot_uq"
  ON "web_adaptive_task_occurrences" USING btree ("tenant_id","learner_id","plan_id","slot_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_adaptive_task_occ_day_idx"
  ON "web_adaptive_task_occurrences" USING btree ("tenant_id","learner_id","civil_day");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_adaptive_task_occ_session_idx"
  ON "web_adaptive_task_occurrences" USING btree ("launched_session_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "web_learner_enrichment_progress" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "offer_id" text NOT NULL,
  "activity_kind" text NOT NULL,
  "subject_key" text NOT NULL,
  "tutor_slug" text,
  "content_id" text NOT NULL,
  "content_version" text NOT NULL,
  "status" text DEFAULT 'in_progress' NOT NULL,
  "narration_enabled" boolean DEFAULT false NOT NULL,
  "position_unit" text DEFAULT 'step' NOT NULL,
  "position_index" integer DEFAULT 0 NOT NULL,
  "civil_day" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_learner_enrichment_content_uq"
  ON "web_learner_enrichment_progress" USING btree ("tenant_id","learner_id","content_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_learner_enrichment_learner_idx"
  ON "web_learner_enrichment_progress" USING btree ("tenant_id","learner_id","updated_at");
--> statement-breakpoint
ALTER TABLE "web_retention_checks" ADD COLUMN IF NOT EXISTS "form_id" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "web_retention_checks" ADD COLUMN IF NOT EXISTS "content_version" text DEFAULT 'v1' NOT NULL;
--> statement-breakpoint
ALTER TABLE "web_retention_checks" ADD COLUMN IF NOT EXISTS "evidence_mode" text DEFAULT 'scored' NOT NULL;
--> statement-breakpoint
ALTER TABLE "web_retention_checks" ADD COLUMN IF NOT EXISTS "initial_choice_id" text;
--> statement-breakpoint
ALTER TABLE "web_retention_checks" ADD COLUMN IF NOT EXISTS "assistance_used" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "web_retention_checks" ADD COLUMN IF NOT EXISTS "retry_choice_id" text;
--> statement-breakpoint
ALTER TABLE "web_retention_checks" ADD COLUMN IF NOT EXISTS "spawned_next_cycle" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "web_retention_events" ADD COLUMN IF NOT EXISTS "payload_digest" text;
--> statement-breakpoint
ALTER TABLE "web_retention_events" ADD COLUMN IF NOT EXISTS "result_json" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
DROP INDEX IF EXISTS "web_retention_event_op_uq";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_retention_event_actor_check_op_uq"
  ON "web_retention_events" USING btree ("tenant_id","learner_id","check_id","client_op_id");
--> statement-breakpoint
ALTER TABLE "web_learner_accessibility_prefs" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "web_lesson_shell_sessions" ADD COLUMN IF NOT EXISTS "task_occurrence_id" text;
--> statement-breakpoint
ALTER TABLE "web_lesson_shell_sessions" ADD COLUMN IF NOT EXISTS "objective_id" text;
--> statement-breakpoint
ALTER TABLE "web_lesson_shell_sessions" ADD COLUMN IF NOT EXISTS "assignment_id" text;
--> statement-breakpoint
ALTER TABLE "web_lesson_shell_sessions" ADD COLUMN IF NOT EXISTS "assignment_version" integer;
--> statement-breakpoint
ALTER TABLE "web_lesson_shell_sessions" ADD COLUMN IF NOT EXISTS "completion_id" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_lesson_shell_session_occ_idx"
  ON "web_lesson_shell_sessions" USING btree ("tenant_id","learner_id","task_occurrence_id");
--> statement-breakpoint
ALTER TABLE "scratch_pad_strokes" ADD COLUMN IF NOT EXISTS "payload_digest" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_artifacts" ADD COLUMN IF NOT EXISTS "artifact_revision" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "artifact_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "artifact_revision" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "lesson_session_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "lesson_step_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "operation_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "scoring_construct" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "resolution_mode" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN IF NOT EXISTS "receipt_digest" text;
