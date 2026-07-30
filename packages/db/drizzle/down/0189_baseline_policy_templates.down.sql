-- ============================================================================
-- DOWN migration for journaled migration 0189_baseline_policy_templates
-- Reverses: drizzle/0189_baseline_policy_templates.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the org policy-template store. Data loss on rollback is every
-- district/school baseline policy template captured since 0189. Learner
-- requirement sets stamped FROM templates are untouched (they are the
-- enforcement surface and keep their district-sourced rows), so learner
-- gating behavior is unchanged by this rollback.
-- ============================================================================

DROP TABLE IF EXISTS "baseline_policy_templates";
