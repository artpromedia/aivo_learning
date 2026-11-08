-- ============================================================================
-- DOWN migration for journaled migration 0395_k_lesson_sessions
-- Reverses: drizzle/0395_k_lesson_sessions.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Destructive to the additive layer only: drops the two kindergarten lesson
-- tables (their indexes, check constraints and erasure-fence triggers go
-- with them). No other table or column was touched by the forward file.
-- Rows are exported first by destructive-exports.json
-- (tutor_k_step_answers, tutor_k_try_at_home_acks).
-- ============================================================================

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "tutor_k_try_at_home_acks";
DROP INDEX IF EXISTS "uq_tutor_k_try_at_home_acks_task";
DROP TABLE IF EXISTS "tutor_k_try_at_home_acks";

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "tutor_k_step_answers";
DROP INDEX IF EXISTS "idx_tutor_k_step_answers_learner_skill";
DROP INDEX IF EXISTS "idx_tutor_k_step_answers_session";
DROP INDEX IF EXISTS "uq_tutor_k_step_answers_attempt";
DROP TABLE IF EXISTS "tutor_k_step_answers";
