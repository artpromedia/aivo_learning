-- DOWN migration for journaled migration 0335_lesson_support_decisions
-- Reverses: drizzle/0335_lesson_support_decisions.sql
-- LOSSY (exported first, see destructive-exports.json): the support decision
-- record is dropped. Rolled-back code never reads it; served sessions keep
-- their readiness on adaptive_lesson_plans (0332) until that is rolled back.
DROP TABLE IF EXISTS "lesson_support_decisions";
