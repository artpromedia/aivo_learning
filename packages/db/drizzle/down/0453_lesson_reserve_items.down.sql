-- ============================================================================
-- DOWN migration for journaled migration 0453_lesson_reserve_items
-- Reverses: drizzle/0453_lesson_reserve_items.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops the generated-lesson reserve (lessons made ahead for upcoming
-- school days: ready, claimed, invalidated or expired). The rows are exported
-- by migrate-down (destructive-exports.json) before the drop. The lesson
-- sessions a claimed row served, and the generated_lesson_scripts rows
-- (status 'reserve') the reserve generated, are untouched; without this table
-- a fresh-generation failure answers the 503 "preparing" state again.
-- Dropping a table drops its policy, its erasure-fence trigger and its indexes.
-- ============================================================================

DROP TABLE IF EXISTS "lesson_reserve_items";
