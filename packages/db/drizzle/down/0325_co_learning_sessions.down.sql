-- DOWN migration for journaled migration 0325_co_learning_sessions
-- Reverses: drizzle/0325_co_learning_sessions.sql
-- LOSSY: co-learning sessions, adult action/observation ledgers and
-- follow-ups are dropped. migrate-down exports them first
-- (destructive-exports.json).
-- ORDER MATTERS: disable the coLearningCoach flag, let live sessions end,
-- then roll back the learning-svc release that reads these tables BEFORE
-- running this file. The lesson-shell answer route queries
-- co_learning_sessions / co_learning_events inside the answer transaction and
-- deliberately fails closed when they are missing (it never assumes an
-- assisted item is independent), so dropping them under the new code would
-- make lesson answers error until the code is rolled back.
DROP TABLE IF EXISTS "co_learning_followups";
DROP TABLE IF EXISTS "co_learning_events";
DROP TABLE IF EXISTS "co_learning_sessions";
