CREATE TABLE IF NOT EXISTS "learner_adaptive_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "profile_version" integer DEFAULT 1 NOT NULL,
  "enrolled_grade" text NOT NULL,
  "target_curriculum_grade" text NOT NULL,
  "curriculum_framework" text DEFAULT 'AIVO' NOT NULL,
  "schooling_mode" text DEFAULT 'in_school' NOT NULL,
  "academic_placements" jsonb DEFAULT '{}' NOT NULL,
  "access_profile" jsonb DEFAULT '{}' NOT NULL,
  "cognitive_profile" jsonb DEFAULT '{}' NOT NULL,
  "accommodations" jsonb DEFAULT '[]' NOT NULL,
  "prerequisite_gaps" jsonb DEFAULT '[]' NOT NULL,
  "evidence_provenance" jsonb DEFAULT '[]' NOT NULL,
  "revision_reason" text DEFAULT 'baseline' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_adaptive_profiles_learner_idx"
  ON "learner_adaptive_profiles" ("learner_id", "profile_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_adaptive_profiles_tenant_idx"
  ON "learner_adaptive_profiles" ("tenant_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "adaptive_lesson_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "subject_id" text NOT NULL,
  "tutor_key" text NOT NULL,
  "profile_version" integer DEFAULT 1 NOT NULL,
  "planner_version" text NOT NULL,
  "target_standard" jsonb NOT NULL,
  "access_plan" jsonb NOT NULL,
  "prerequisite_bridge" jsonb DEFAULT '[]' NOT NULL,
  "scaffold_start" integer NOT NULL,
  "scaffold_end" integer,
  "mastery_evidence_plan" jsonb DEFAULT '[]' NOT NULL,
  "adaptations_applied" jsonb DEFAULT '[]' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "completed_at" timestamp
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_lesson_plans_session_idx"
  ON "adaptive_lesson_plans" ("lesson_session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_lesson_plans_learner_idx"
  ON "adaptive_lesson_plans" ("learner_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "adaptive_mastery_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "subject_key" text NOT NULL,
  "skill_id" text NOT NULL,
  "standard_code" text,
  "target_grade" text,
  "support_level" integer NOT NULL,
  "modality" text,
  "attempted" integer NOT NULL,
  "correct" integer NOT NULL,
  "hints_used" integer DEFAULT 0 NOT NULL,
  "outcome" text NOT NULL,
  "confidence" real DEFAULT 0.5 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_mastery_evidence_learner_skill_idx"
  ON "adaptive_mastery_evidence" ("learner_id", "skill_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_mastery_evidence_session_idx"
  ON "adaptive_mastery_evidence" ("lesson_session_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "adaptive_explainability_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid,
  "decision" text NOT NULL,
  "reason" text NOT NULL,
  "evidence_sources" jsonb DEFAULT '[]' NOT NULL,
  "confidence" real DEFAULT 0.5 NOT NULL,
  "learner_facing_summary" text DEFAULT '' NOT NULL,
  "parent_facing_summary" text DEFAULT '' NOT NULL,
  "teacher_facing_summary" text DEFAULT '' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_explainability_learner_idx"
  ON "adaptive_explainability_events" ("learner_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_explainability_session_idx"
  ON "adaptive_explainability_events" ("lesson_session_id");
