-- ============================================================================
-- DOWN migration for journaled migration 0190_gradebook_concurrency
-- Reverses: drizzle/0190_gradebook_concurrency.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the grade_categories.updated_at concurrency column. Data loss on
-- rollback is only the last-modified stamp per category; category names,
-- weights, assignments and scores are untouched. The web category editor
-- falls back to unconditioned writes until the column returns.
-- ============================================================================

ALTER TABLE "grade_categories" DROP COLUMN IF EXISTS "updated_at";
