-- ============================================================================
-- DOWN migration for journaled migration 0347_ix04_lms_assignments_passback
-- Reverses: drizzle/0347_ix04_lms_assignments_passback.sql
-- Hand-written (IX04). Apply via: pnpm --filter @aivo/db run db:migrate:down
-- (never psql by hand in prod).
-- LOSSY: every LMS assignment binding (deep-linked resource links, provider
-- coursework ids, grading mode) and the passback ledger (what was posted to
-- each LMS gradebook, pending retries) are dropped. Rolled-back code never
-- reads either table, so nothing posts after the rollback; scores already
-- posted stay in the LMS gradebooks. Re-applying the forward migration
-- starts with no assignments: teachers re-run deep linking / re-create
-- coursework, or an operator restores the rows from the pre-rollback export.
-- ============================================================================
DROP INDEX IF EXISTS "lms_passback_attempts_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_passback_attempts_assignment_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_passback_attempts_drain_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_passback_attempts_idempotency_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "lms_passback_attempts";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_assignments_connection_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_assignments_platform_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_assignments_activity_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_assignments_classroom_status_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_assignments_external_assignment_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "lms_assignments_resource_link_uq";
--> statement-breakpoint
DROP TABLE IF EXISTS "lms_assignments";
