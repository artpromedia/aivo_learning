-- ============================================================================
-- DOWN migration for journaled migration 0519_student_match_queue
-- Reverses: drizzle/0519_student_match_queue.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops student_match_queue, the list of roster students a school
-- administrator still has to match to a learner, with each decision already
-- made. migrate-down exports the rows first (destructive-exports.json).
-- Matches already applied to learners stay; the next sync finds the unmatched
-- students again, and a dismissed student comes back as pending.
-- ============================================================================

DROP INDEX IF EXISTS "idx_student_match_queue_pending";
DROP INDEX IF EXISTS "uq_student_match_queue_conn_ext";
DROP TABLE IF EXISTS "student_match_queue";
