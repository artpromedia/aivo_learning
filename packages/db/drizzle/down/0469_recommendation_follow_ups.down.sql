-- ============================================================================
-- DOWN migration for journaled migration 0469_recommendation_follow_ups
-- Reverses: drizzle/0469_recommendation_follow_ups.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "recommendation_follow_ups";
--> statement-breakpoint
DROP POLICY IF EXISTS "recommendation_follow_ups_tenant" ON "recommendation_follow_ups";
--> statement-breakpoint
DROP INDEX IF EXISTS "recommendation_follow_ups_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "recommendation_follow_ups_tenant_rec_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "recommendation_follow_ups";
