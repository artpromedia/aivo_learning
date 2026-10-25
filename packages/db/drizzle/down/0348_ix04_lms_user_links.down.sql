-- ============================================================================
-- DOWN migration for journaled migration 0348_ix04_lms_user_links
-- Reverses: drizzle/0348_ix04_lms_user_links.sql
-- Hand-written (IX04). Apply via: pnpm --filter @aivo/db run db:migrate:down
-- (never psql by hand in prod).
-- LOSSY: the LMS user -> AIVO user links, LMS course -> classroom links, SIS
-- roster entity links and each district's recorded student-data consent
-- basis are dropped. The AIVO users / learners / classrooms / enrollments
-- those links point at are NOT touched. Rolled-back code never reads these
-- tables. After re-applying the forward migration, launches re-link users by
-- roster record / email (no duplicate accounts), course links re-resolve on
-- the next launch, the next SIS sync re-creates roster links — but every
-- district admin must RE-RECORD the consent basis before any learner can
-- launch again (fail closed), unless an operator restores
-- tenant_student_data_consent from the pre-rollback export.
-- ============================================================================
DROP TABLE IF EXISTS "tenant_student_data_consent";
--> statement-breakpoint
DROP INDEX IF EXISTS "roster_entity_links_school_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "roster_entity_links_classroom_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "roster_entity_links_identity_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "roster_entity_links";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_course_links_classroom_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_course_links_identity_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "lms_course_links";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_user_links_user_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_user_links_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_user_links_user_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_user_links_identity_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "lms_user_links";
