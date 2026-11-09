-- Workstream A6 (GL-A6-4) — evidence age as a first-class column.
--
-- Staleness of a learner's skill state was approximated per-run from
-- updated_at, which also moves on non-evidence writes (recalibration,
-- backfills), silently making stale skills look fresh. last_evidence_at is
-- stamped by mastery-svc on every observation — graded answers AND access
-- barriers (evidence of contact, if not of ability) — and by nothing else.
-- Backfill: the best available approximation from real evidence timestamps;
-- rows with no evidence timestamps stay NULL (honest "never observed"
-- rather than a fabricated freshness).
ALTER TABLE "learner_skill_mastery"
  ADD COLUMN IF NOT EXISTS "last_evidence_at" timestamp;
--> statement-breakpoint
UPDATE "learner_skill_mastery"
SET "last_evidence_at" = GREATEST(
  COALESCE("last_independent_at", '-infinity'::timestamp),
  COALESCE("last_supported_at", '-infinity'::timestamp)
)
WHERE "last_evidence_at" IS NULL
  AND ("last_independent_at" IS NOT NULL OR "last_supported_at" IS NOT NULL);
