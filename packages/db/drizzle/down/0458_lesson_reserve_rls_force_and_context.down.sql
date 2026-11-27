-- ============================================================================
-- DOWN migration for journaled migration 0458_lesson_reserve_rls_force_and_context
-- Reverses: drizzle/0458_lesson_reserve_rls_force_and_context.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

ALTER TABLE "lesson_reserve_items"
  DROP CONSTRAINT IF EXISTS "chk_lesson_reserve_invalidated_reason";
--> statement-breakpoint
ALTER TABLE "lesson_reserve_items"
  ADD CONSTRAINT "chk_lesson_reserve_invalidated_reason"
  CHECK ("state" <> 'invalidated' OR "invalidated_reason" IS NOT NULL);
--> statement-breakpoint
DROP INDEX IF EXISTS "lesson_reserve_items_tenant_learner_state_idx";
--> statement-breakpoint
ALTER TABLE "lesson_reserve_items"
  DROP COLUMN IF EXISTS "learner_context_digest";
--> statement-breakpoint
ALTER TABLE "lesson_reserve_items" NO FORCE ROW LEVEL SECURITY;
