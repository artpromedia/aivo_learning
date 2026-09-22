-- ============================================================================
-- DOWN migration for journaled migration 0294_c05_tutor_agent_effects_possibly_landed
-- Reverses: drizzle/0294_c05_tutor_agent_effects_possibly_landed.sql
-- Hand-written (C05 fix round 9); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one boolean column with a default, derived state only
-- (it is re-derived at the next re-take of a row). Dropping it loses the
-- fence's memory of which pending re-takes may already have landed: a
-- pre-0294 tutor-svc build reads the ledger without it (the column is not
-- part of any key, index or writer contract). Nothing to export.
ALTER TABLE "tutor_agent_effects" DROP COLUMN IF EXISTS "possibly_landed";
