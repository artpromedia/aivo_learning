-- ============================================================================
-- DOWN migration for journaled migration 0187_baseline_generated_items
-- Reverses: drizzle/0187_baseline_generated_items.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the frozen generated-item instance store. Data loss on rollback is
-- the per-serve presentation provenance (payloads, gate verdicts, source
-- modes) captured since 0187. Measurement truth (assessment_bank_versions /
-- assessment_bank_items, session state, response logs) is untouched, so
-- pre-0187 behavior is fully restored.
-- ============================================================================

DROP TABLE IF EXISTS "baseline_generated_items";
