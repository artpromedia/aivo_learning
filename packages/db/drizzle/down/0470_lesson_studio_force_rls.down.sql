-- ============================================================================
-- DOWN migration for journaled migration 0470_lesson_studio_force_rls
-- Reverses: drizzle/0470_lesson_studio_force_rls.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- ============================================================================
ALTER TABLE "lesson_studio_step_work" NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_studio_reviews" NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_studio_generations" NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_studio_assignments" NO FORCE ROW LEVEL SECURITY;
