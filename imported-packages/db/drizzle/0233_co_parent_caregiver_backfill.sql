-- Co-parent-as-caregiver backfill (data-only, idempotent).
--
-- Before "Other parent or guardian" became a first-class contributor role,
-- households filed a co-parent as a caregiver (learner_caregivers), which
-- served them the caregiver instrument and caregiver access. This migration
-- promotes ONLY the unambiguous cases into the canonical parent/guardian
-- ledger (learner_parents):
--
--   * the caregiver row is live (PENDING/ACCEPTED/ACTIVE),
--   * its free-text `relationship` normalizes to an EXACT parent/guardian
--     token (list below — no fuzzy matching, no guessing),
--   * and no live learner_parents seat already exists for the same user
--     (or, for pending email-only invites, the same email).
--
-- Migrated rows are created with source='caregiver_migration' and
-- counts_toward_plan=false: these relationships predate the parent-seat
-- entitlement model, and retroactively charging a seat could lock a family
-- out of a relationship they already relied on. The original caregiver row
-- is left untouched (history + any caregiver-scope surfaces keep working);
-- product can retire it deliberately once the parent seat is confirmed.
--
-- AMBIGUOUS records ('grandparent', 'family friend', blank, …) are NOT
-- migrated. scripts/report-co-parent-migration.mjs emits the manual-review
-- report enumerating them; a human decides.
--
-- Idempotent: WHERE NOT EXISTS guards both the user-keyed and email-keyed
-- paths, and re-running never duplicates (the partial unique indexes on
-- learner_parents are a second line of defense).
INSERT INTO "learner_parents" (
  "tenant_id", "learner_id", "user_id", "parent_email", "is_primary",
  "source", "status", "invited_by", "permission_profile",
  "counts_toward_plan", "plan_id_at_creation", "enterprise_contract_id",
  "invited_at", "accepted_at", "suspended_at", "revoked_at", "expires_at"
)
SELECT
  lc."tenant_id", lc."learner_id", lc."caregiver_user_id", lc."caregiver_email", false,
  'caregiver_migration', lc."status", lc."invited_by", '{}'::jsonb,
  false, lc."plan_id_at_creation", lc."enterprise_contract_id",
  lc."invited_at", lc."accepted_at", lc."suspended_at", lc."revoked_at", lc."expires_at"
FROM "learner_caregivers" lc
WHERE lc."status" IN ('PENDING', 'ACCEPTED', 'ACTIVE')
  AND lower(btrim(coalesce(lc."relationship", ''))) IN (
    'parent', 'co-parent', 'coparent', 'co parent',
    'mother', 'father', 'mom', 'dad',
    'stepmother', 'stepfather', 'step-parent', 'step parent', 'stepparent',
    'step-mother', 'step mother', 'step-father', 'step father',
    'legal guardian', 'legal_guardian', 'guardian'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "learner_parents" lp
    WHERE lp."learner_id" = lc."learner_id"
      AND lp."status" IN ('PENDING', 'ACCEPTED', 'ACTIVE', 'SUSPENDED')
      AND (
        (lc."caregiver_user_id" IS NOT NULL AND lp."user_id" = lc."caregiver_user_id")
        OR (lc."caregiver_user_id" IS NULL AND lp."parent_email" IS NOT NULL
            AND lower(lp."parent_email") = lower(lc."caregiver_email"))
      )
  );
