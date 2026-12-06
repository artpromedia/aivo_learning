-- ============================================================================
-- DOWN migration for journaled migration 0491_accommodation_token_mappings
-- Reverses: drizzle/0491_accommodation_token_mappings.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every mapping rule (signed or not), every unmapped
-- item and every learner's parent accommodations. Back them up before
-- rolling back anywhere they were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "sped_accommodation_unmapped";
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_accommodation_unmapped_tenant" ON "sped_accommodation_unmapped";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_accommodation_unmapped_guard" ON "sped_accommodation_unmapped";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_accommodation_unmapped";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_accommodation_unmapped_guard();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "accommodation_token_mappings_guard" ON "accommodation_token_mappings";
--> statement-breakpoint
DROP TABLE IF EXISTS "accommodation_token_mappings";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_accommodation_token_mapping_guard();
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_parent_accommodations";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "parent_accommodations";
