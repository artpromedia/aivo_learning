-- The generated-lesson reserve: per learner and tutor, two to three school
-- days of GENERATED lessons made ahead, so a child is never kept waiting when
-- a fresh generation fails or runs past its deadline (learning-svc
-- services/lesson-reserve.ts).
--
--   lesson_reserve_items
--       one prepared lesson for one planned school day. Produced by the same
--       generator, gates and answer isolation as a fresh serve, for the
--       learner's profile revision at fill time. Served at most once: prepare
--       claims the oldest `ready` row whose objective, grade target, rubric
--       version and profile revision still match (UPDATE ... WHERE state =
--       'ready' ... RETURNING, SKIP LOCKED) and binds the claimed session in
--       the session-create transaction. `invalidated` rows carry a reason and
--       are never served; `expired` rows passed plan_day + 7 days.
--
-- Learner-scoped: tenant-isolated by row-level security, behind the privacy
-- erasure fence, exported (without `script`, the answer-bearing template)
-- and erased by learning-svc's lifecycle subscriber. Additive only: no
-- existing table, row or column is changed.
CREATE TABLE "lesson_reserve_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "tutor_slug" text NOT NULL,
  "subject" text NOT NULL,
  "format" text NOT NULL DEFAULT 'lesson_shell',
  "skill_code" text NOT NULL,
  "objective_id" text NOT NULL,
  "grade_target" text NOT NULL,
  "rubric_version" text NOT NULL,
  "profile_revision" text NOT NULL,
  "plan_day" date NOT NULL,
  "generation_id" text NOT NULL,
  "content_hash" varchar(80) NOT NULL,
  "prompt_version" text NOT NULL,
  "model_policy_version" text NOT NULL,
  "safety_policy_version" text NOT NULL,
  "grounding_key" text NOT NULL,
  "quality_gate_result" jsonb,
  "safety_gate_result" jsonb,
  "grounding_receipt" jsonb,
  "activity_plan" jsonb,
  "script" jsonb NOT NULL,
  "model" text,
  "metering" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "state" text NOT NULL DEFAULT 'ready',
  "claimed_session_id" uuid,
  "claimed_at" timestamp with time zone,
  "claim_request_key" text,
  "invalidated_reason" text,
  "invalidated_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone NOT NULL,
  CONSTRAINT "chk_lesson_reserve_state" CHECK ("state" IN ('ready', 'claimed', 'invalidated', 'expired')),
  CONSTRAINT "chk_lesson_reserve_format" CHECK ("format" IN ('lesson_shell', 'lesson_studio_v1')),
  CONSTRAINT "chk_lesson_reserve_invalidated_reason" CHECK ("state" <> 'invalidated' OR "invalidated_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX "lesson_reserve_items_claim_idx"
  ON "lesson_reserve_items" ("tenant_id", "learner_id", "tutor_slug", "format", "objective_id", "plan_day", "created_at")
  WHERE "state" = 'ready';
--> statement-breakpoint
CREATE INDEX "lesson_reserve_items_learner_idx"
  ON "lesson_reserve_items" ("learner_id", "tenant_id", "created_at");
--> statement-breakpoint
CREATE INDEX "lesson_reserve_items_state_idx"
  ON "lesson_reserve_items" ("state", "expires_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_reserve_claim_request"
  ON "lesson_reserve_items" ("tenant_id", "learner_id", "tutor_slug", "claim_request_key")
  WHERE "claim_request_key" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_lesson_reserve_claimed_session"
  ON "lesson_reserve_items" ("claimed_session_id")
  WHERE "claimed_session_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "lesson_reserve_items" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "lesson_reserve_items_tenant" ON "lesson_reserve_items"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence" BEFORE INSERT OR UPDATE ON public."lesson_reserve_items" FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
