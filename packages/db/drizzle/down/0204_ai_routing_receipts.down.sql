-- Down for 0204_ai_routing_receipts: drop the routing-receipt table.
-- Reversal cost: routing receipts fall back to structured log lines only
-- (the gateway already emits them); no other table references this one.
DROP INDEX IF EXISTS "ai_routing_receipts_tenant_day_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "ai_routing_receipts";
