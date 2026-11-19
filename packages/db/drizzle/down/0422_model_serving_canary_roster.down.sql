-- ============================================================================
-- DOWN migration for journaled migration 0422_model_serving_canary_roster
-- Reverses: drizzle/0422_model_serving_canary_roster.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP INDEX IF EXISTS "model_serving_canary_roster_scope_state_idx";

DROP TABLE IF EXISTS "model_serving_canary_roster";
