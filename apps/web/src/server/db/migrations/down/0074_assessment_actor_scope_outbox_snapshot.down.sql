-- ============================================================================
-- DOWN migration for apps/web journal 0074_assessment_actor_scope_outbox_snapshot
-- Reverses: apps/web/src/server/db/migrations/0074_assessment_actor_scope_outbox_snapshot.sql
-- Hand-written and reviewed. Apply via: node packages/db/scripts/run-journal-down.mjs \
--   --journal-dir apps/web/src/server/db/migrations --steps N
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
--   * the pre-0074 unique key is (learner_id, respondent_id). A person who has
--     since given assessments for one learner in TWO roles holds two rows, and
--     that key cannot hold both. The rollback REFUSES while such rows exist:
--     deciding which role's answers survive is a human decision, never this
--     file's. Resolve them (export, then remove the row that should not
--     remain) and re-run;
--   * the outbox payload snapshots are dropped: a pre-0074 worker delivers a
--     queued version from the LIVE row again. Drain the outbox first
--     (status = 'pending' count is 0) so no queued version changes meaning.
-- ============================================================================

DO $$
DECLARE
  offending integer;
BEGIN
  SELECT count(*) INTO offending FROM (
    SELECT 1 FROM "learner_assessments" GROUP BY "learner_id", "respondent_id" HAVING count(*) > 1
  ) d;
  IF offending > 0 THEN
    RAISE EXCEPTION USING
      MESSAGE = format('0074 rollback refused: %s (learner, respondent) pair(s) hold assessments in more than one role, which the pre-0074 unique key cannot hold', offending),
      HINT = 'Export those rows, remove the one that should not remain for each pair, then re-run the rollback.',
      ERRCODE = 'unique_violation';
  END IF;
END $$;

DROP INDEX IF EXISTS "learner_assessment_actor_scope_uq";

CREATE UNIQUE INDEX IF NOT EXISTS "learner_assessment_respondent_idx"
  ON "learner_assessments" USING btree ("learner_id","respondent_id");

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "legacy_role_ambiguity";

ALTER TABLE "assessment_sync_outbox" DROP COLUMN IF EXISTS "payload_hash";

ALTER TABLE "assessment_sync_outbox" DROP COLUMN IF EXISTS "payload";

ALTER TABLE "assessment_sync_outbox" DROP COLUMN IF EXISTS "submission_version";
