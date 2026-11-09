-- DOWN migration for journaled migration 0356_homework_correction_versions
-- Reverses: drizzle/0356_homework_correction_versions.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- LOSSY: drops the homework_artifacts and homework_assignment_versions
-- tables (uploaded pages and the immutable version history) and the
-- correction-binding columns, and remaps any CANCELLED assignment rows to
-- FAILED so the homework_status enum can be rebuilt without 'CANCELLED'
-- (PostgreSQL cannot drop a single enum value; the rebuild below restores
-- the exact pre-0356 type). Restore path: homework_artifacts,
-- homework_assignment_versions AND the CANCELLED homework_assignments rows
-- are exported by migrate-down (destructive-exports.json) before any change.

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
--> statement-breakpoint
UPDATE "homework_assignments" SET "status" = 'FAILED' WHERE "status" = 'CANCELLED';
--> statement-breakpoint
ALTER TYPE "homework_status" RENAME TO "homework_status_pre0356_down";
--> statement-breakpoint
CREATE TYPE "homework_status" AS ENUM ('PROCESSING', 'READY', 'IN_PROGRESS', 'COMPLETED', 'FAILED');
--> statement-breakpoint
ALTER TABLE "homework_assignments" ALTER COLUMN "status" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "homework_assignments" ALTER COLUMN "status" TYPE "homework_status" USING "status"::text::"homework_status";
--> statement-breakpoint
ALTER TABLE "homework_assignments" ALTER COLUMN "status" SET DEFAULT 'PROCESSING';
--> statement-breakpoint
DROP TYPE "homework_status_pre0356_down";
