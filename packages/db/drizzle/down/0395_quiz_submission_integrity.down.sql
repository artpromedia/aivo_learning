-- ============================================================================
-- DOWN migration for journaled migration 0395_quiz_submission_integrity
-- Reverses: drizzle/0395_quiz_submission_integrity.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Restores the parked duplicate response rows from the backfill table, then
-- drops the constraints, the idempotency column and the backfill table. The
-- recomputed submission totals are NOT rolled back to their inflated values
-- (the inflated numbers were the defect); see the runbook registry entry.
-- -- IRREVERSIBLE: pre-0395 inflated score/pct_correct values are not
-- restored. Restore path: the parked rows in quiz_responses_dedup_backfill
-- (re-inserted below) let an operator recompute any historical total.
-- ============================================================================

ALTER TABLE "quiz_submissions" DROP CONSTRAINT IF EXISTS "ck_quiz_submissions_score_bounds";
ALTER TABLE "quiz_responses" DROP CONSTRAINT IF EXISTS "ck_quiz_responses_points_bounds";

DROP INDEX IF EXISTS "uq_quiz_responses_submission_question";

INSERT INTO "quiz_responses" (id, tenant_id, submission_id, question_id, response, is_correct, points_earned, created_at)
SELECT b.id, b.tenant_id, b.submission_id, b.question_id, b.response, b.is_correct, b.points_earned, b.created_at
  FROM "quiz_responses_dedup_backfill" b
 WHERE EXISTS (SELECT 1 FROM "quiz_submissions" s WHERE s.id = b.submission_id)
ON CONFLICT (id) DO NOTHING;

DROP TABLE IF EXISTS "quiz_responses_dedup_backfill";

DROP INDEX IF EXISTS "uq_quiz_submissions_submission_key";
DROP INDEX IF EXISTS "idx_quiz_submissions_learner";
ALTER TABLE "quiz_submissions" DROP COLUMN IF EXISTS "submission_key";
