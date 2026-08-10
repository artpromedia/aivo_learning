-- Down for 0205_mastery_evidence_age: drop the staleness anchor column.
-- Reversal cost: evidence-age queries fall back to the updated_at
-- approximation (the pre-0205 behavior). The backfilled values are
-- derivable again from last_independent_at/last_supported_at, so no
-- information is permanently lost for backfilled rows; values stamped on
-- barrier-only observations after 0205 are lost on downgrade.
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "last_evidence_at";
