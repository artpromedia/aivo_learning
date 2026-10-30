-- DOWN migration for journaled migration 0355_lesson_preparation_requests
-- Reverses: drizzle/0355_lesson_preparation_requests.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops the lesson_preparation_requests table and every preparation
-- record in it. The readiness projection then has no durable "preparing"
-- evidence, so affected cells read as unavailable until re-requested.
-- Restore path: rows are exported by migrate-down (destructive-exports.json)
-- before the drop.

DROP TABLE IF EXISTS "lesson_preparation_requests";
