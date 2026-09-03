-- ============================================================================
-- DOWN migration for journaled migration 0258_model_serving_shared_state
-- Reverses: drizzle/0258_model_serving_shared_state.sql
-- Hand-written (CC-05); reviewed, reversible: the tables hold only
-- consumed single-use assertions (self-pruning) and the runtime kill-switch
-- lever — dropping them re-arms nothing and releases nothing durable (the
-- env lever AIVO_MODEL_KILL_SWITCH is unaffected).
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP INDEX IF EXISTS "model_serving_consumed_jti_expires_idx";

DROP TABLE IF EXISTS "model_serving_consumed_jti";

DROP TABLE IF EXISTS "model_serving_kill_switch";
