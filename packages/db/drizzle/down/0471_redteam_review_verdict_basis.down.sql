-- ============================================================================
-- DOWN migration for journaled migration 0471_redteam_review_verdict_basis
-- Reverses: drizzle/0471_redteam_review_verdict_basis.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- ============================================================================
-- Dropping the columns returns the cache to "one verdict per tenant and digest,
-- no expiry". The dropped values are exported first (destructive-exports.json).
ALTER TABLE "redteam_review_verdicts" DROP COLUMN IF EXISTS "expires_at";
--> statement-breakpoint
ALTER TABLE "redteam_review_verdicts" DROP COLUMN IF EXISTS "review_basis";
