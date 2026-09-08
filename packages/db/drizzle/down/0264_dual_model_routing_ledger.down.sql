-- ============================================================================
-- DOWN migration for journaled migration 0264_dual_model_routing_ledger
-- Reverses: drizzle/0264_dual_model_routing_ledger.sql
-- Hand-written and reviewed (ADR 0024 / CC-38). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope:
--   * DROPS ai_routing_review_queue (operator review facts — registered in
--     destructive-exports.json so src/migrate-down.ts exports every row to
--     JSONL first and refuses to roll back if the export fails);
--   * drops the five routing-attribution columns of ai_routing_receipts and
--     their CHECKs (column contents are exported first — destructive-exports);
--   * the family CHECK is untouched (that is 0263).
-- ============================================================================

DROP TABLE IF EXISTS "ai_routing_review_queue";

ALTER TABLE "ai_routing_receipts" DROP CONSTRAINT IF EXISTS "ai_routing_receipts_escalation_keys_ck";

ALTER TABLE "ai_routing_receipts" DROP CONSTRAINT IF EXISTS "ai_routing_receipts_validation_keys_ck";

ALTER TABLE "ai_routing_receipts" DROP CONSTRAINT IF EXISTS "ai_routing_receipts_model_attribution_keys_ck";

ALTER TABLE "ai_routing_receipts" DROP CONSTRAINT IF EXISTS "ai_routing_receipts_routing_keys_ck";

ALTER TABLE "ai_routing_receipts" DROP CONSTRAINT IF EXISTS "ai_routing_receipts_served_pool_ck";

DROP INDEX IF EXISTS "ai_routing_receipts_pool_day_idx";

ALTER TABLE "ai_routing_receipts"
  DROP COLUMN IF EXISTS "escalation",
  DROP COLUMN IF EXISTS "validation",
  DROP COLUMN IF EXISTS "model_attribution",
  DROP COLUMN IF EXISTS "served_pool",
  DROP COLUMN IF EXISTS "routing";
