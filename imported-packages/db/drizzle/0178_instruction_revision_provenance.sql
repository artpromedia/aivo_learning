-- AIVO-P1-11 — revision provenance on instruction records.
--
-- Every tutor turn, lesson session, and learning path adapts instruction from
-- a Brain Clone revision and (transitively) a learner-adaptive-profile
-- revision — but none of them recorded WHICH one. The only trace was an
-- incidental copy of the whole brain row inside tutor_sessions.brain_context
-- (a jsonb blob: not a column, not queryable, not schema-guaranteed, and
-- sourced from the LATEST brain row rather than the approved one). There was
-- no queryable link from any piece of instruction to the revision that
-- justified it.
--
-- Adds typed, nullable provenance columns (additive — historical rows keep
-- NULL, which reads as "provenance unrecorded", never fabricated):
--
--   brain_state_id / brain_version / brain_approval_status — the exact brain
--     revision consumed (approval_status recorded AT CONSUMPTION TIME, so a
--     later regeneration cannot rewrite what this session saw);
--   profile_revision_id — the learner_adaptive_profiles revision id (UUID)
--     pinned by that brain revision or resolved directly.
--
-- adaptive_lesson_plans / adaptive_mastery_evidence already carried the
-- integer profile_version; the UUID revision id becomes the authoritative key
-- alongside it (versions restart per learner; ids do not).

ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "brain_state_id" text;
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "brain_version" integer;
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "brain_approval_status" varchar(40);
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;

ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "brain_state_id" text;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "brain_version" integer;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "brain_approval_status" varchar(40);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;

ALTER TABLE "learning_paths" ADD COLUMN IF NOT EXISTS "brain_state_id" text;
ALTER TABLE "learning_paths" ADD COLUMN IF NOT EXISTS "brain_version" integer;
ALTER TABLE "learning_paths" ADD COLUMN IF NOT EXISTS "brain_approval_status" varchar(40);
ALTER TABLE "learning_paths" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;

ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "brain_state_id" text;
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "brain_version" integer;
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "brain_approval_status" varchar(40);
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;

ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;
ALTER TABLE "adaptive_mastery_evidence" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;
