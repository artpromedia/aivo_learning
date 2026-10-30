-- DOWN migration for journaled migration 0356_homework_correction_versions
-- Reverses: drizzle/0356_homework_correction_versions.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops the homework_artifacts and homework_assignment_versions
-- tables (uploaded pages and the immutable version history) and the
-- correction-binding columns. Restore path: both tables are exported by
-- migrate-down (destructive-exports.json) before the drop.
--
-- IRREVERSIBLE (enum value): PostgreSQL cannot remove an enum value, so
-- homework_status keeps 'CANCELLED'. Restore path: no row uses it after the
-- cancelled_at column is dropped and tutor-svc stops writing it; a full
-- removal would require an enum rebuild, documented in the runbooks.

ALTER TABLE "homework_intakes" DROP COLUMN IF EXISTS "assignment_version";
--> statement-breakpoint
ALTER TABLE "homework_intakes" DROP COLUMN IF EXISTS "assignment_id";
--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP COLUMN IF EXISTS "cancelled_at";
--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP COLUMN IF EXISTS "artifact_id";
--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP COLUMN IF EXISTS "current_version";
--> statement-breakpoint
DROP TABLE IF EXISTS "homework_assignment_versions";
--> statement-breakpoint
DROP TABLE IF EXISTS "homework_artifacts";
