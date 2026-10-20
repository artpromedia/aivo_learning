-- DOWN migration for journaled migration 0325_co_learning_sessions
-- Reverses: drizzle/0325_co_learning_sessions.sql
-- LOSSY: co-learning sessions, adult action/observation ledgers and
-- follow-ups are dropped. migrate-down exports them first
-- (destructive-exports.json). Disable the coLearningCoach flag and let live
-- sessions end before rolling back: the lesson-shell answer route reads
-- co_learning_events and falls back to "no adult effect" once it is gone,
-- which would let a previously assisted item count independently.
DROP TABLE IF EXISTS "co_learning_followups";
DROP TABLE IF EXISTS "co_learning_events";
DROP TABLE IF EXISTS "co_learning_sessions";
