-- LS-3: the aivo.lesson.v1 studio format (content discriminator
-- LESSON_STUDIO_V1) wired into learning-svc.
--
--   lesson_studio_assignments
--       the assignment record: objective, rubric reference with learner-safe
--       criteria, the host-held scoring key, the plan the generation is asked
--       for, the ordered child occurrence pins and, once one is accepted, the
--       authorized generation id.
--   lesson_studio_generations
--       the store behind the studio runtime's lookup / publishOnce ports. One
--       row per FULL scope string (unique): an insert-if-absent in one
--       transaction returns the winning committed row. Holds the whole
--       StoredGeneratedLesson with the system-prompt SHA-256, the canonical
--       content SHA-256, schema and model versions, the provider request id,
--       the review receipt, the repair count and ai-svc's serving receipt id.
--   lesson_studio_reviews
--       one row per host review decision; its receipt is what an accepted
--       generation stores.
--   lesson_studio_step_work
--       the screens' Session for one step of one lesson session (bounded,
--       strokes included). Revisions, digests, receipts and attempts stay in
--       the learner-work/v1 stores (the session row and lesson_shell_events).
--
-- All four hold learner-facing generated content or a learner's own work, so
-- each is tenant-isolated by row-level security, carries the privacy erasure
-- fence, and is exported and erased by learning-svc's lifecycle subscriber.
-- Additive only: no existing table, row or column is changed.
CREATE TABLE "lesson_studio_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "assignment_id" text NOT NULL,
  "occurrence_id" text NOT NULL,
  "task_occurrence_id" uuid,
  "tutor_slug" text NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "approval_version" integer NOT NULL DEFAULT 1,
  "objective" jsonb NOT NULL,
  "rubric" jsonb NOT NULL,
  "scoring" jsonb,
  "plan" jsonb NOT NULL,
  "step_occurrences" jsonb NOT NULL,
  "profile_revision_pin" text,
  "authorized_generation_id" text,
  "superseded_generations" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "lesson_session_id" uuid,
  "created_by" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_lesson_studio_assignment_status" CHECK ("status" IN ('active', 'withdrawn'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_studio_assignment_occurrence"
  ON "lesson_studio_assignments" ("tenant_id", "learner_id", "assignment_id", "occurrence_id");
--> statement-breakpoint
CREATE INDEX "lesson_studio_assignments_learner_idx"
  ON "lesson_studio_assignments" ("learner_id", "tenant_id", "created_at");
--> statement-breakpoint
CREATE INDEX "lesson_studio_assignments_task_occurrence_idx"
  ON "lesson_studio_assignments" ("task_occurrence_id");
--> statement-breakpoint
CREATE TABLE "lesson_studio_generations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "assignment_row_id" uuid NOT NULL,
  "scope" text NOT NULL,
  "scope_family" varchar(64) NOT NULL,
  "generation_id" text NOT NULL,
  "record" jsonb NOT NULL,
  "prompt_sha256" varchar(64) NOT NULL,
  "content_sha256" varchar(64) NOT NULL,
  "schema_version" text NOT NULL,
  "model_version" text NOT NULL,
  "provider_request_id" text NOT NULL,
  "review_receipt" text NOT NULL,
  "repair_count" integer NOT NULL DEFAULT 0,
  "serving_receipt_id" text,
  "provenance" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_studio_generation_scope"
  ON "lesson_studio_generations" ("scope");
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_studio_generation_id"
  ON "lesson_studio_generations" ("generation_id");
--> statement-breakpoint
CREATE INDEX "lesson_studio_generations_family_idx"
  ON "lesson_studio_generations" ("tenant_id", "scope_family", "created_at");
--> statement-breakpoint
CREATE INDEX "lesson_studio_generations_learner_idx"
  ON "lesson_studio_generations" ("learner_id", "tenant_id", "created_at");
--> statement-breakpoint
CREATE TABLE "lesson_studio_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "assignment_row_id" uuid NOT NULL,
  "receipt" text NOT NULL,
  "reviewer" text NOT NULL,
  "policy_version" text NOT NULL,
  "decision" text NOT NULL,
  "checks" jsonb NOT NULL,
  "content_sha256" varchar(64) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_lesson_studio_review_decision" CHECK ("decision" IN ('accepted', 'rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_studio_review_receipt"
  ON "lesson_studio_reviews" ("receipt");
--> statement-breakpoint
CREATE INDEX "lesson_studio_reviews_assignment_idx"
  ON "lesson_studio_reviews" ("assignment_row_id", "created_at");
--> statement-breakpoint
CREATE INDEX "lesson_studio_reviews_learner_idx"
  ON "lesson_studio_reviews" ("learner_id", "tenant_id", "created_at");
--> statement-breakpoint
CREATE TABLE "lesson_studio_step_work" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "step_occurrence_id" text NOT NULL,
  "revision" integer NOT NULL,
  "session" jsonb NOT NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_studio_step_work"
  ON "lesson_studio_step_work" ("lesson_session_id", "step_occurrence_id");
--> statement-breakpoint
CREATE INDEX "lesson_studio_step_work_learner_idx"
  ON "lesson_studio_step_work" ("learner_id", "tenant_id", "updated_at");
--> statement-breakpoint
ALTER TABLE "lesson_studio_assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "lesson_studio_assignments_tenant" ON "lesson_studio_assignments"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
ALTER TABLE "lesson_studio_generations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "lesson_studio_generations_tenant" ON "lesson_studio_generations"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
ALTER TABLE "lesson_studio_reviews" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "lesson_studio_reviews_tenant" ON "lesson_studio_reviews"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
ALTER TABLE "lesson_studio_step_work" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "lesson_studio_step_work_tenant" ON "lesson_studio_step_work"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence" BEFORE INSERT OR UPDATE ON public."lesson_studio_assignments" FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence" BEFORE INSERT OR UPDATE ON public."lesson_studio_generations" FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence" BEFORE INSERT OR UPDATE ON public."lesson_studio_reviews" FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence" BEFORE INSERT OR UPDATE ON public."lesson_studio_step_work" FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
