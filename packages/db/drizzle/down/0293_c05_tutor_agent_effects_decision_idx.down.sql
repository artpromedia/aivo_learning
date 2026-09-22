-- ============================================================================
-- DOWN migration for journaled migration 0293_c05_tutor_agent_effects_decision_idx
-- Reverses: drizzle/0293_c05_tutor_agent_effects_decision_idx.sql
-- Hand-written (C05 fix round 4); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one plain (non-unique) index, no data. Dropping it
-- loses nothing but the access path: `listDecisionEffects` and the cascade
-- from `tutor_agent_decisions` fall back to the 0287 sequential scan of the
-- ledger, exactly as before this migration. Nothing to export.
DROP INDEX IF EXISTS "tutor_agent_effects_decision_idx";
