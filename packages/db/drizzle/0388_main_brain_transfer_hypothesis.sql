-- ============================================================================
-- Cross-domain learning transfer — learner-scoped transfer hypotheses in the
-- ONE Main Brain finding model (ADR 0011), not a new store.
-- Owner: recommendation-svc (write, from learning-svc's transactional outbox
-- `learning.transfer_trial`); learning-svc lesson prepare (read).
-- ============================================================================
-- A transfer hypothesis ("this learner's reading strategy may help this
-- science skill") is a context-bound, target-verified finding: its source
-- evidence ids live in evidence_ids (so the existing F1 evidence-correction
-- route supersedes it like any other finding), its counterevidence trials in
-- conflicts, and its lifecycle state in current_state. It never carries or
-- moves mastery. This migration only admits the new finding type.
-- ============================================================================

ALTER TABLE "main_brain_findings"
  DROP CONSTRAINT "chk_mbf_finding_type";

ALTER TABLE "main_brain_findings"
  ADD CONSTRAINT "chk_mbf_finding_type" CHECK ("finding_type" IN (
    'insufficient_evidence','not_assessed','progressing','mastered_with_support','mastered_independent',
    'plateau','volatile','access_barrier','prerequisite_gap','sustained_regression','stale_evidence','rebaseline_due',
    'transfer_hypothesis'
  ));
