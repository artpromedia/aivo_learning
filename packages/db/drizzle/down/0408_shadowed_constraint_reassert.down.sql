-- ============================================================================
-- DOWN migration for journaled migration 0408_shadowed_constraint_reassert
-- Reverses: drizzle/0408_shadowed_constraint_reassert.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope (same rule as 0367's down): 0408 only re-asserts what 0388
-- and 0393 define. Reversing it must NOT remove those migrations' effects, so
-- this down re-states the same end state — a no-op on a healthy database that
-- leaves a repaired one repaired. No row is touched.
-- ============================================================================

ALTER TABLE "main_brain_findings" DROP CONSTRAINT IF EXISTS "chk_mbf_finding_type";
ALTER TABLE "main_brain_findings"
  ADD CONSTRAINT "chk_mbf_finding_type" CHECK ("finding_type" IN (
    'insufficient_evidence','not_assessed','progressing','mastered_with_support','mastered_independent',
    'plateau','volatile','access_barrier','prerequisite_gap','sustained_regression','stale_evidence','rebaseline_due',
    'transfer_hypothesis'
  ));

ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge','studio_practice_wrapper','studio_practice_lessons'));
