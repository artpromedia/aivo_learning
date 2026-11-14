-- Re-assert two CHECK constraints whose replacement a long-lived database
-- can have skipped.
--
-- 0388_main_brain_transfer_hypothesis (`when` 1792526404499) only drops and
-- re-adds chk_mbf_finding_type to admit 'transfer_hypothesis'. On staging the
-- twf6vb stack's seven migrations had already moved the journal head to
-- 1792526404506 under their old tags, so the migrator skipped main's 0388,
-- and the evidence-based backfill counts it as recorded: its constraint name
-- exists (with the OLD list), and the replacement rule only replays
-- unrecorded entries. 0389_cross_domain_review_controls' replacement of
-- learning_content_reviews_content_kind_check was skipped there the same way
-- (heal run 42926451828: "skipping data-only statement 0"); 0393 re-creates
-- it, but whether 0393 executed or was only recorded on staging is not
-- evidenced. Reproduced by scripts/migrations/staging-reconcile-rehearsal.sh:
-- without this file the staging-shaped database keeps the 12-value
-- chk_mbf_finding_type while a fresh chain has 13.
--
-- Both lists are copied verbatim from their latest definitions (0388, 0393);
-- each is a superset of every earlier list, so existing rows validate. On a
-- database that already has them this is a no-op apart from re-validation.
-- As an unrecorded DROP/ADD pair this entry is always executed (migrator
-- tail, or heal) wherever it is not yet recorded. No data change.

ALTER TABLE "main_brain_findings" DROP CONSTRAINT IF EXISTS "chk_mbf_finding_type";
ALTER TABLE "main_brain_findings"
  ADD CONSTRAINT "chk_mbf_finding_type" CHECK ("finding_type" IN (
    'insufficient_evidence','not_assessed','progressing','mastered_with_support','mastered_independent',
    'plateau','volatile','access_barrier','prerequisite_gap','sustained_regression','stale_evidence','rebaseline_due',
    'transfer_hypothesis'
  ));

ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge','studio_practice_wrapper','studio_practice_lessons'));
