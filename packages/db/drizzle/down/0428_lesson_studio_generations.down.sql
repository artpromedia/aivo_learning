-- DOWN migration for journaled migration 0428_lesson_studio_generations
-- Reverses: drizzle/0428_lesson_studio_generations.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops the aivo.lesson.v1 studio assignments, the accepted
-- generations with their provenance, the review records and the learners'
-- saved step work. The rows are exported by migrate-down
-- (destructive-exports.json) before the drop. The lesson sessions that held
-- the work (lesson_sessions rows whose session_data.format is
-- LESSON_STUDIO_V1) and their attempt events are untouched; without these
-- tables they can no longer be opened by the studio routes.
-- Dropping a table drops its policy, its erasure-fence trigger and its indexes.
DROP TABLE IF EXISTS "lesson_studio_step_work";

DROP TABLE IF EXISTS "lesson_studio_reviews";

DROP TABLE IF EXISTS "lesson_studio_generations";

DROP TABLE IF EXISTS "lesson_studio_assignments";
