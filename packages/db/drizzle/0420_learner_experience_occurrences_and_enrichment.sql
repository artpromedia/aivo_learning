CREATE TABLE "learner_plan_task_occurrences" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "plan_id" text NOT NULL,
  "civil_day" text NOT NULL,
  "time_zone" text NOT NULL DEFAULT 'UTC',
  "slot_key" text NOT NULL,
  "category" text NOT NULL,
  "target_kind" text NOT NULL,
  "tutor_slug" text,
  "objective_id" text,
  "graph_skill_id" text,
  "content_version" text,
  "assignment_id" text,
  "assignment_version" integer,
  "evidence_mode" text NOT NULL DEFAULT 'scored',
  "state" text NOT NULL DEFAULT 'ready',
  "launched_session_id" uuid,
  "completion_id" uuid,
  "offline_grant_id" uuid,
  "duration_minutes" integer NOT NULL DEFAULT 10,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "started_at" timestamptz,
  "completed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_learner_plan_task_occ_category" CHECK ("category" IN ('required', 'selected', 'optional', 'reset', 'enrichment')),
  CONSTRAINT "chk_learner_plan_task_occ_evidence_mode" CHECK ("evidence_mode" IN ('scored', 'practice_only', 'observation', 'participation', 'unscored')),
  CONSTRAINT "chk_learner_plan_task_occ_state" CHECK ("state" IN ('ready', 'in-progress', 'completed', 'unavailable', 'pending-validation'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_learner_plan_task_occ_slot" ON "learner_plan_task_occurrences" ("tenant_id", "learner_id", "plan_id", "slot_key");
--> statement-breakpoint
CREATE INDEX "idx_learner_plan_task_occ_day" ON "learner_plan_task_occurrences" ("tenant_id", "learner_id", "civil_day");
--> statement-breakpoint
CREATE INDEX "idx_learner_plan_task_occ_session" ON "learner_plan_task_occurrences" ("launched_session_id");
--> statement-breakpoint
CREATE TABLE "learner_enrichment_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "offer_id" text NOT NULL,
  "activity_kind" text NOT NULL,
  "subject_key" text NOT NULL,
  "tutor_slug" text,
  "content_id" text NOT NULL,
  "content_version" text NOT NULL,
  "status" text NOT NULL DEFAULT 'in_progress',
  "narration_enabled" boolean NOT NULL DEFAULT false,
  "position_unit" text NOT NULL DEFAULT 'step',
  "position_index" integer NOT NULL DEFAULT 0,
  "civil_day" text,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "started_at" timestamptz NOT NULL DEFAULT now(),
  "completed_at" timestamptz,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_learner_enrichment_kind" CHECK ("activity_kind" IN ('skill_practice', 'reading_chapter', 'project')),
  CONSTRAINT "chk_learner_enrichment_status" CHECK ("status" IN ('offered', 'in_progress', 'done', 'declined')),
  CONSTRAINT "chk_learner_enrichment_pos_unit" CHECK ("position_unit" IN ('chapter', 'page', 'step', 'milestone'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_learner_enrichment_content" ON "learner_enrichment_sessions" ("tenant_id", "learner_id", "content_id");
--> statement-breakpoint
CREATE INDEX "idx_learner_enrichment_learner" ON "learner_enrichment_sessions" ("tenant_id", "learner_id", "updated_at");
--> statement-breakpoint
ALTER TABLE "lesson_sessions" ADD COLUMN "task_occurrence_id" uuid;
--> statement-breakpoint
ALTER TABLE "lesson_sessions" ADD COLUMN "assignment_id" text;
--> statement-breakpoint
ALTER TABLE "lesson_sessions" ADD COLUMN "assignment_version" integer;
--> statement-breakpoint
ALTER TABLE "offline_package_grants" ADD COLUMN "task_occurrence_id" uuid;
--> statement-breakpoint
CREATE INDEX "offline_package_grants_occurrence_idx" ON "offline_package_grants" ("task_occurrence_id");
--> statement-breakpoint
ALTER TABLE "learner_recognition_grants" ADD COLUMN "evidence_outcome" text;
--> statement-breakpoint
ALTER TABLE "learner_recognition_grants" ADD COLUMN "objective_id" text;
--> statement-breakpoint
ALTER TABLE "learner_recognition_grants" ADD COLUMN "policy_version" text;
--> statement-breakpoint
ALTER TABLE "learner_recognition_grants" ADD COLUMN "retracted_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "learner_recognition_grants" ADD COLUMN "retraction_reason" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_strokes" ADD COLUMN "payload_digest" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_artifacts" ADD COLUMN "artifact_revision" integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "artifact_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "artifact_revision" integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "lesson_session_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "lesson_step_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "operation_id" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "scoring_construct" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "resolution_mode" text;
--> statement-breakpoint
ALTER TABLE "scratch_pad_recognition_results" ADD COLUMN "receipt_digest" text;
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence" BEFORE INSERT OR UPDATE ON public."learner_plan_task_occurrences" FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence" BEFORE INSERT OR UPDATE ON public."learner_enrichment_sessions" FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" = ANY (ARRAY['project_template'::text, 'project_rubric'::text, 'co_learning_followup'::text, 'co_learning_cue_set'::text, 'explanation_extension'::text, 'cross_domain_relation'::text, 'cross_domain_no_bridge'::text, 'studio_practice_wrapper'::text, 'studio_practice_lessons'::text, 'concept_bundle'::text, 'objective_teaching_pack'::text]));
