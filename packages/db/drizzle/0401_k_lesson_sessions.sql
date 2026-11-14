-- Kindergarten lesson sessions (K2 + K5 of
-- docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md).
-- Owner: tutor-svc (write + read); learning-svc's K progress projection (K4)
-- reads the per-skill counts only through tutor-svc's internal feed.
--
-- `tutor_k_step_answers`: ONE row per attempt at one served step of a
-- `k_lesson` tutor session. The server scores every answer against the
-- pinned content pack; `result` ('correct' | 'incorrect' | 'support' |
-- 'skipped') and `supported` (guided phase, or a reteach already served for
-- the skill in this session) are server facts — nothing client-declared is
-- scored and the answer key is never stored or served. `response` holds the
-- learner's own work only ({ choiceId, placements, touchTrace }), bounded by
-- the route. `skipped` is unanswered, never incorrect. Nothing here is
-- mastery: the completion route turns these rows into the session's outcome
-- record (receipt key `k_step:<id>`), which explains mastery and never moves it.
--
-- `tutor_k_try_at_home_acks`: the adult's "we tried it" / "not yet" on a
-- transfer (try-at-home) task — adult-reported, informational, one row per
-- (tenant, learner, task) replaced in place; no outbox row, no mastery write.
--
-- No backfill: both tables are new. Reversible (see down/0395_*.down.sql).
CREATE TABLE IF NOT EXISTS "tutor_k_step_answers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL,
  "plan_version" integer NOT NULL,
  "step_id" varchar(200) NOT NULL,
  "activity_id" varchar(160) NOT NULL,
  "content_pack_id" varchar(120) NOT NULL,
  "content_pack_version" varchar(32) NOT NULL,
  "skill_id" varchar(160) NOT NULL,
  "phase" varchar(32) NOT NULL,
  "interaction" varchar(32) NOT NULL,
  "attempt_no" integer NOT NULL,
  "result" varchar(16) NOT NULL,
  "supported" boolean NOT NULL DEFAULT false,
  "response" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "response_digest" varchar(64) NOT NULL,
  "answered_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_tutor_k_step_answers_result" CHECK (
    "result" IN ('correct', 'incorrect', 'support', 'skipped')
  ),
  CONSTRAINT "chk_tutor_k_step_answers_attempt" CHECK ("attempt_no" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tutor_k_step_answers_attempt"
  ON "tutor_k_step_answers" ("session_id", "step_id", "attempt_no");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tutor_k_step_answers_session"
  ON "tutor_k_step_answers" ("session_id", "answered_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tutor_k_step_answers_learner_skill"
  ON "tutor_k_step_answers" ("tenant_id", "learner_id", "skill_id", "answered_at");
--> statement-breakpoint
-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379/0381/0384/0387/0390).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'tutor_k_step_answers' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.tutor_k_step_answers
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tutor_k_try_at_home_acks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "task_id" varchar(240) NOT NULL,
  "outcome" varchar(16) NOT NULL,
  "acknowledged_by_user_id" uuid,
  "acknowledged_by_role" varchar(32) NOT NULL,
  "acknowledged_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_tutor_k_try_at_home_acks_outcome" CHECK ("outcome" IN ('tried', 'not_yet'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tutor_k_try_at_home_acks_task"
  ON "tutor_k_try_at_home_acks" ("tenant_id", "learner_id", "task_id");
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'tutor_k_try_at_home_acks' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.tutor_k_try_at_home_acks
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
