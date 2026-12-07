-- ============================================================================
-- DOWN migration for journaled migration 0496_sped_objective_links
-- Reverses: drizzle/0496_sped_objective_links.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every objective's skill and standard links. Back them
-- up before rolling back anywhere they were written, and note that a signed
-- version whose hash covers them will then fail its content-hash check.
-- ============================================================================
ALTER TABLE "sped_objectives" DROP CONSTRAINT IF EXISTS "chk_sped_objectives_standard_refs";
--> statement-breakpoint
ALTER TABLE "sped_objectives" DROP CONSTRAINT IF EXISTS "chk_sped_objectives_skill_refs";
--> statement-breakpoint
ALTER TABLE "sped_objectives" DROP COLUMN IF EXISTS "standard_refs";
--> statement-breakpoint
ALTER TABLE "sped_objectives" DROP COLUMN IF EXISTS "skill_refs";
