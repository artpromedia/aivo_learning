-- ============================================================================
-- DOWN migration for journaled migration 0178_instruction_revision_provenance
-- Reverses: drizzle/0178_instruction_revision_provenance.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the additive provenance columns. Data loss on rollback is the
-- provenance itself (which did not exist before this migration); no
-- instruction content is touched.
-- ============================================================================

ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "brain_state_id";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "brain_version";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "brain_approval_status";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "profile_revision_id";

ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "brain_state_id";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "brain_version";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "brain_approval_status";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "profile_revision_id";

ALTER TABLE "learning_paths" DROP COLUMN IF EXISTS "brain_state_id";
ALTER TABLE "learning_paths" DROP COLUMN IF EXISTS "brain_version";
ALTER TABLE "learning_paths" DROP COLUMN IF EXISTS "brain_approval_status";
ALTER TABLE "learning_paths" DROP COLUMN IF EXISTS "profile_revision_id";

ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "brain_state_id";
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "brain_version";
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "brain_approval_status";
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "profile_revision_id";

ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "profile_revision_id";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "profile_revision_id";
