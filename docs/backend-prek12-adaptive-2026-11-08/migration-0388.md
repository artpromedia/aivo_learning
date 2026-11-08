# Migration 0388 — quiz submission integrity (rollback and backfill plan)

Files: `packages/db/drizzle/0388_quiz_submission_integrity.sql`,
`packages/db/drizzle/down/0388_quiz_submission_integrity.down.sql`, journal idx 388.

## What it changes
1. `quiz_responses`: unique index `uq_quiz_responses_submission_question (submission_id, question_id)`.
2. `quiz_submissions.submission_key varchar(200)` + partial unique index
   `uq_quiz_submissions_submission_key (tenant_id, quiz_id, learner_id, submission_key) WHERE submission_key IS NOT NULL`
   + `idx_quiz_submissions_learner (tenant_id, learner_id)`.
3. Check constraints `ck_quiz_submissions_score_bounds` (0 ≤ score ≤ max_score, 0 ≤ pct ≤ 100) and
   `ck_quiz_responses_points_bounds` (points_earned ≥ 0), added NOT VALID then VALIDATED.

## Backfill (runs inside the migration, reviewed)
- Historical duplicate response rows (same submission + question) are parked verbatim in
  `quiz_responses_dedup_backfill` (same columns + `backfilled_at`), keeping the EARLIEST row per pair.
- Every submission that lost a row has `score` recomputed from its surviving responses and
  `pct_correct` recomputed and clamped to [0, 100]. Inflated totals are therefore corrected, not kept.
- Validation of the bound constraints runs AFTER the recompute; a legacy row that still violates a
  bound fails the migration loudly for operator repair (the parked table is the evidence).

Pre-flight query for operators (expected count of parked rows):
```sql
SELECT count(*) FROM (
  SELECT submission_id, question_id FROM quiz_responses GROUP BY 1,2 HAVING count(*) > 1
) d;
```

## Rollback
`pnpm --filter @aivo/db run db:migrate:down -- --steps 1` (production: through the preflight wrapper).
The down file drops the constraints and indexes, re-inserts the parked duplicate rows, drops the
backfill table and the `submission_key` column. Inflated pre-0388 totals are NOT restored
(registered as IRREVERSIBLE in the down file; the parked rows allow recomputation if ever needed).

## Verified locally
Applied on a fresh Postgres 16 cluster with the full journal (0000–0388); `db:check:down` passes
(every journal entry has a down file). The family-svc suites that exercise the constraints
(`quiz-submission-integrity.test.ts`) assert the DB refuses a duplicate response row and an
out-of-bound score.
