-- ============================================================================
-- DOWN migration for journaled migration 0308_assignment_entry
-- Reverses: drizzle/0308_assignment_entry.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: drops the intake/version/ledger rows written under
-- 0308; the teacher_lesson_assignments added columns hold v1 rows whose
-- versions would become unrepresentable after removal.
DROP TABLE IF EXISTS "homework_intakes";
--> statement-breakpoint
DROP TABLE IF EXISTS "assignment_completion_ledger";
--> statement-breakpoint
DROP TABLE IF EXISTS "teacher_assignment_versions";
--> statement-breakpoint
ALTER TABLE "teacher_lesson_assignments"
  DROP COLUMN IF EXISTS "version",
  DROP COLUMN IF EXISTS "objective_snapshot",
  DROP COLUMN IF EXISTS "due_at",
  DROP COLUMN IF EXISTS "due_tz",
  DROP COLUMN IF EXISTS "withdrawn_at";
