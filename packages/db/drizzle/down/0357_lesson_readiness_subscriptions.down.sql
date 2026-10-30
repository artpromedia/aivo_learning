-- DOWN migration for journaled migration 0357_lesson_readiness_subscriptions
-- Reverses: drizzle/0357_lesson_readiness_subscriptions.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops every "tell me when it's ready" subscription. Recipients who
-- opted in stop being notified until they opt in again. Restore path: rows
-- are exported by migrate-down (destructive-exports.json) before the drop.

DROP TABLE IF EXISTS "lesson_readiness_subscriptions";
