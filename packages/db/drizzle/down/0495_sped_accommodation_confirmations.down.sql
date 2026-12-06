-- ============================================================================
-- DOWN migration for journaled migration 0495_sped_accommodation_confirmations
-- Reverses: drizzle/0495_sped_accommodation_confirmations.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every adult's accommodation decision; lessons then
-- apply no mapped token until each is confirmed again. Export them before
-- rolling back anywhere they were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "sped_accommodation_confirmations";
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_accommodation_confirmations_tenant" ON "sped_accommodation_confirmations";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_accommodation_confirmations_guard" ON "sped_accommodation_confirmations";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_accommodation_confirmations";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_accommodation_confirmation_guard();
