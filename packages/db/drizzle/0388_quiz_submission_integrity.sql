-- Teacher-quiz submission integrity (audit B01/B02).
-- Owner: family-svc (write), apps/web + apps/mobile quiz surfaces (read).
--
-- 1. quiz_responses gains a uniqueness rule on (submission_id, question_id).
--    The submit route used to grade every raw answer in the request body, so a
--    repeated correct answer for one question was inserted twice and counted
--    twice. The route now rejects duplicate question ids before any write;
--    this index makes the database refuse what the route would otherwise
--    let through under a bug or a concurrent partial write.
--
--    Backfill plan (reviewed): historical duplicates are REMOVED before the
--    index is created, keeping the EARLIEST row for each (submission,
--    question) pair, then every affected submission's score/pct_correct is
--    RECOMPUTED from its surviving responses so no learner keeps inflated
--    points. The removed rows are copied to quiz_responses_dedup_backfill
--    (same columns + backfilled_at) so the cleanup is auditable and the down
--    migration can restore them verbatim.
--
-- 2. quiz_submissions gains submission_key: the Idempotency-Key the client
--    sent on POST /api/family/quizzes/:id/submit (null for pre-0388 rows and
--    for callers that did not send one). Unique per (tenant, quiz, learner,
--    key) so a retried submit replays the recorded receipt instead of
--    creating a second graded attempt.
--
-- 3. Score bounds: 0 <= score <= max_score, 0 <= pct_correct <= 100 on
--    submissions; 0 <= points_earned on responses. Checked NOT VALID first so
--    the constraint never blocks the migration on a legacy row; the
--    VALIDATE below runs after the recompute and reports any row that still
--    violates the bound instead of silently keeping it.

CREATE TABLE IF NOT EXISTS "quiz_responses_dedup_backfill" (
  LIKE "quiz_responses" INCLUDING DEFAULTS,
  "backfilled_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- Keep the earliest response per (submission, question); park the rest.
WITH ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY submission_id, question_id ORDER BY created_at ASC, id ASC) AS rn
    FROM "quiz_responses"
),
dups AS (SELECT id FROM ranked WHERE rn > 1),
moved AS (
  INSERT INTO "quiz_responses_dedup_backfill"
    (id, tenant_id, submission_id, question_id, response, is_correct, points_earned, created_at)
  SELECT r.id, r.tenant_id, r.submission_id, r.question_id, r.response, r.is_correct, r.points_earned, r.created_at
    FROM "quiz_responses" r JOIN dups d ON d.id = r.id
  ON CONFLICT DO NOTHING
  RETURNING id
)
DELETE FROM "quiz_responses" r USING dups d WHERE r.id = d.id;

-- Recompute totals for every submission that lost a duplicate row.
UPDATE "quiz_submissions" s
   SET score = agg.score,
       pct_correct = CASE WHEN s.max_score > 0 THEN LEAST(100, GREATEST(0, round((agg.score / s.max_score) * 100)::int)) ELSE 0 END
  FROM (
    SELECT r.submission_id, COALESCE(SUM(r.points_earned), 0)::real AS score
      FROM "quiz_responses" r
     WHERE r.submission_id IN (SELECT DISTINCT submission_id FROM "quiz_responses_dedup_backfill")
     GROUP BY r.submission_id
  ) agg
 WHERE agg.submission_id = s.id;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_quiz_responses_submission_question"
  ON "quiz_responses" ("submission_id", "question_id");

ALTER TABLE "quiz_submissions"
  ADD COLUMN IF NOT EXISTS "submission_key" varchar(200);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_quiz_submissions_submission_key"
  ON "quiz_submissions" ("tenant_id", "quiz_id", "learner_id", "submission_key")
  WHERE "submission_key" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_quiz_submissions_learner"
  ON "quiz_submissions" ("tenant_id", "learner_id");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_quiz_submissions_score_bounds') THEN
    ALTER TABLE "quiz_submissions"
      ADD CONSTRAINT "ck_quiz_submissions_score_bounds"
      CHECK (score >= 0 AND max_score >= 0 AND score <= max_score AND pct_correct >= 0 AND pct_correct <= 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_quiz_responses_points_bounds') THEN
    ALTER TABLE "quiz_responses"
      ADD CONSTRAINT "ck_quiz_responses_points_bounds"
      CHECK (points_earned >= 0) NOT VALID;
  END IF;
END $$;

-- Validate after the recompute. A legacy row outside the bounds fails the
-- migration loudly (operator repairs it with the backfill table as evidence)
-- rather than being carried forward as a trusted score.
ALTER TABLE "quiz_submissions" VALIDATE CONSTRAINT "ck_quiz_submissions_score_bounds";
ALTER TABLE "quiz_responses" VALIDATE CONSTRAINT "ck_quiz_responses_points_bounds";
