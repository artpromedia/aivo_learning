-- DOWN migration for journaled migration 0320_adaptive_teaching_loop
-- Reverses: drizzle/0320_adaptive_teaching_loop.sql

DROP INDEX IF EXISTS "uq_entry_check_sessions_open";
-- IRREVERSIBLE: restoring the per-domain open-session index fails when a
-- learner holds two open entry checks for different concepts of one domain.
-- Restore path: close (skip) all but one open session per learner+domain,
-- then re-run the statement below.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_entry_check_sessions_open" ON "entry_check_sessions" ("tenant_id", "learner_id", "domain") WHERE "status" IN ('offered','access_setup','active','paused');
ALTER TABLE "entry_check_sessions" DROP COLUMN IF EXISTS "concept_id";
DROP TABLE IF EXISTS "concept_coverage_requests";
DROP TABLE IF EXISTS "lesson_shell_plan_revisions";
DROP TABLE IF EXISTS "learner_prerequisite_frontiers";
