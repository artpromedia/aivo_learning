-- ============================================================================
-- DOWN migration for journaled migration 0388_main_brain_transfer_hypothesis
-- Reverses: drizzle/0388_main_brain_transfer_hypothesis.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- 'transfer_hypothesis' rows would violate the restored constraint and are
-- DELETED. They are exported first (destructive-exports.json), so the
-- rollback is lossless-by-default. Mastery, other findings, recommendations
-- and source evidence are untouched: hypotheses never carried mastery.
-- ============================================================================

DELETE FROM "main_brain_findings" WHERE "finding_type" = 'transfer_hypothesis';

ALTER TABLE "main_brain_findings"
  DROP CONSTRAINT "chk_mbf_finding_type";

ALTER TABLE "main_brain_findings"
  ADD CONSTRAINT "chk_mbf_finding_type" CHECK ("finding_type" IN ('insufficient_evidence','not_assessed','progressing','mastered_with_support','mastered_independent','plateau','volatile','access_barrier','prerequisite_gap','sustained_regression','stale_evidence','rebaseline_due'));
