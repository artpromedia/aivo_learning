-- Down migration for 0276_tutor_scoring_receipts.
-- Drops the scoring-receipt ledger. Receipts are derived server verdicts
-- (re-creatable only by re-scoring), so rolling back removes the outcome
-- route's receipt-resolution source — the route then refuses observations
-- (fail-closed) rather than trusting clients.
DROP INDEX IF EXISTS "tutor_scoring_receipts_learner_idx";
DROP INDEX IF EXISTS "tutor_scoring_receipts_session_idx";
DROP TABLE IF EXISTS "tutor_scoring_receipts";
