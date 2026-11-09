CREATE TABLE IF NOT EXISTS "generated_lesson_scripts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tutor_slug" text NOT NULL,
  "subject_key" text NOT NULL,
  "skill_code" text NOT NULL,
  "grade_target" text NOT NULL,
  "delivery_level" text NOT NULL,
  "template" jsonb NOT NULL,
  "model" text,
  "quality_log" jsonb,
  "status" text DEFAULT 'active' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "generated_lesson_scripts_cell_idx"
  ON "generated_lesson_scripts" ("tutor_slug", "skill_code", "grade_target", "delivery_level", "status");
