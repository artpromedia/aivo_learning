-- ============================================================================
-- DOWN migration for journaled migration 0179_bank_review_state
-- Reverses: drizzle/0179_bank_review_state.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the review-state column. Rollback loses the review gate, so the
-- serving layer's approved-only filter must be rolled back with it.
-- ============================================================================

ALTER TABLE "assessment_bank_versions" DROP COLUMN IF EXISTS "review_state";
