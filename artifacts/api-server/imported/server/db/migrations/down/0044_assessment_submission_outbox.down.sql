-- DOWN migration for 0044_assessment_submission_outbox
-- Reverses: src/server/db/migrations/0044_assessment_submission_outbox.sql

DROP INDEX IF EXISTS "assessment_outbox_status_idx";

DROP INDEX IF EXISTS "assessment_outbox_client_idx";

DROP TABLE IF EXISTS "assessment_sync_outbox";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "locale";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "instrument_version";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "synced_at";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "sync_error";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "sync_status";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "submission_version";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "submitted_at";

ALTER TABLE "learner_assessments" DROP COLUMN IF EXISTS "respondent_relationship";

ALTER TABLE "brain_states" DROP COLUMN IF EXISTS "bundle_snapshot_id";

ALTER TABLE "brain_states" DROP COLUMN IF EXISTS "learning_profile_version";

ALTER TABLE "brain_states" DROP COLUMN IF EXISTS "learning_profile_revision_id";
