-- AIVO-P1-11 follow-up — revision provenance on gradebook_entries.
--
-- Migration 0178 added the brain/profile revision provenance columns to
-- tutor_sessions, lesson_sessions, learning_paths, and homework_sessions,
-- and the drizzle schema declared the same four columns on
-- gradebook_entries — but 0178's SQL never altered that table. Because
-- drizzle emits every mapped column, ANY insert into gradebook_entries
-- (learning-svc mastery writes on session completion) and every bare
-- select (governance data export) fails with "column does not exist" on a
-- correctly-migrated database.
--
-- Adds the same typed, nullable provenance columns (additive — historical
-- rows keep NULL, which reads as "provenance unrecorded", never
-- fabricated), closing the schema/SQL drift.

ALTER TABLE "gradebook_entries" ADD COLUMN IF NOT EXISTS "brain_state_id" text;
ALTER TABLE "gradebook_entries" ADD COLUMN IF NOT EXISTS "brain_version" integer;
ALTER TABLE "gradebook_entries" ADD COLUMN IF NOT EXISTS "brain_approval_status" varchar(40);
ALTER TABLE "gradebook_entries" ADD COLUMN IF NOT EXISTS "profile_revision_id" uuid;
