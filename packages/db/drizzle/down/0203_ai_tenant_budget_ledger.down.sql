-- Down for 0203_ai_tenant_budget_ledger: drop the fleet budget ledger.
-- Reversal cost: fleet-wide budget enforcement degrades back to the
-- per-replica in-process counter (ai-svc keeps serving; the watchdog's
-- log-aggregation alerts remain). No other table references this one.
DROP TABLE IF EXISTS "ai_tenant_budget_ledger";
