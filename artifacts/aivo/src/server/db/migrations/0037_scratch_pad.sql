-- Scratch pad (web BFF fallback store) — mirrors learning-svc scratch_pad_* tables;
-- artifacts persist vector JSON + preview SVG inline (no object storage in the BFF).
CREATE TABLE IF NOT EXISTS "scratch_pad_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "lesson_id" text DEFAULT '' NOT NULL,
  "subject_id" text DEFAULT '' NOT NULL,
  "tutor_key" text DEFAULT '' NOT NULL,
  "mode" text NOT NULL,
  "template" text NOT NULL,
  "prompt" text DEFAULT '' NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "support_level" text DEFAULT 'moderate' NOT NULL,
  "recognition_policy" text DEFAULT 'none' NOT NULL,
  "skill_id" text DEFAULT '' NOT NULL,
  "target_standard" text DEFAULT '' NOT NULL,
  "profile_version" integer DEFAULT 0 NOT NULL,
  "adaptation_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "beat_id" text DEFAULT '' NOT NULL,
  "surface_id" text DEFAULT '' NOT NULL,
  "expected_evidence_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "page_count" integer DEFAULT 1 NOT NULL,
  "last_seq" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "submitted_at" timestamp with time zone,
  "deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_session_learner_idx" ON "scratch_pad_sessions" ("tenant_id","learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_session_lesson_idx" ON "scratch_pad_sessions" ("tenant_id","lesson_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scratch_pad_pages" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "tenant_id" text NOT NULL,
  "page_index" integer DEFAULT 0 NOT NULL,
  "strokes_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "objects_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_page_session_idx" ON "scratch_pad_pages" ("session_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_scratch_pad_page_session_index_uq" ON "scratch_pad_pages" ("session_id","page_index");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scratch_pad_strokes" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "page_id" text NOT NULL,
  "tenant_id" text NOT NULL,
  "seq" integer NOT NULL,
  "payload_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "stroke_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_stroke_session_idx" ON "scratch_pad_strokes" ("session_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_scratch_pad_stroke_seq_uq" ON "scratch_pad_strokes" ("session_id","page_id","seq");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scratch_pad_artifacts" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "tenant_id" text NOT NULL,
  "vector_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "preview_svg" text DEFAULT '' NOT NULL,
  "mime_type" text DEFAULT 'application/json' NOT NULL,
  "width" integer DEFAULT 0 NOT NULL,
  "height" integer DEFAULT 0 NOT NULL,
  "duration_ms" integer DEFAULT 0 NOT NULL,
  "stroke_count" integer DEFAULT 0 NOT NULL,
  "page_count" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_artifact_session_idx" ON "scratch_pad_artifacts" ("session_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scratch_pad_recognition_results" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "tenant_id" text NOT NULL,
  "recognition_type" text NOT NULL,
  "result_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "confidence" real DEFAULT 0 NOT NULL,
  "confidence_band" text DEFAULT 'not_recognized' NOT NULL,
  "model_version" text DEFAULT '' NOT NULL,
  "scoring_rule" text DEFAULT '' NOT NULL,
  "requires_human_review" boolean DEFAULT false NOT NULL,
  "learner_confirmed" boolean DEFAULT false NOT NULL,
  "adult_confirmed" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_recognition_session_idx" ON "scratch_pad_recognition_results" ("session_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scratch_pad_feedback" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "tenant_id" text NOT NULL,
  "actor_type" text NOT NULL,
  "actor_id" text DEFAULT '' NOT NULL,
  "feedback_text" text DEFAULT '' NOT NULL,
  "rubric_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_feedback_session_idx" ON "scratch_pad_feedback" ("session_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scratch_pad_review_events" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "actor_type" text NOT NULL,
  "actor_id" text DEFAULT '' NOT NULL,
  "action" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_review_session_idx" ON "scratch_pad_review_events" ("session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_scratch_pad_review_learner_idx" ON "scratch_pad_review_events" ("tenant_id","learner_id");
