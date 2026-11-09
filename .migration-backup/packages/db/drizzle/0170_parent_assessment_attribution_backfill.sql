-- ADR 0009 §3 / migration doc §4 — repair caregiver submissions mislabeled as
-- parent by the v1 sync (which posted every role to the parent endpoint with
-- no relationship column). Idempotent data-only backfill:
--   1. rows submitted by an ACCEPTED caregiver who is NOT the learner's
--      verified education decision-maker → submitter_relationship='caregiver',
--      verified_education_decision_authority=false;
--   2. remaining unattributed rows → relationship 'parent', with the verified
--      flag STRICTLY (submitted_by = learners.parent_id).
-- Only rows with submitter_relationship IS NULL are touched, so re-running
-- (and new correctly-attributed rows) are never rewritten.

UPDATE "parent_assessments" pa
SET "submitter_relationship" = 'caregiver',
    "verified_education_decision_authority" = false
FROM "learners" l
WHERE pa."learner_id" = l."id"
  AND pa."submitter_relationship" IS NULL
  AND pa."submitted_by" IS NOT NULL
  AND pa."submitted_by" IS DISTINCT FROM l."parent_id"
  AND EXISTS (
    SELECT 1 FROM "learner_caregivers" lc
    WHERE lc."learner_id" = pa."learner_id"
      AND lc."caregiver_user_id" = pa."submitted_by"
      AND lc."status" = 'ACCEPTED'
  );
--> statement-breakpoint
UPDATE "parent_assessments" pa
SET "submitter_relationship" = 'parent',
    "verified_education_decision_authority" = (pa."submitted_by" IS NOT DISTINCT FROM l."parent_id" AND pa."submitted_by" IS NOT NULL)
FROM "learners" l
WHERE pa."learner_id" = l."id"
  AND pa."submitter_relationship" IS NULL;
