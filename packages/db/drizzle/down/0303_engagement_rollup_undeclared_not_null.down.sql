-- ============================================================================
-- DOWN migration for journaled migration 0303_engagement_rollup_undeclared_not_null
-- Reverses: drizzle/0303_engagement_rollup_undeclared_not_null.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: the forward migration only drops NOT NULL on columns the
-- repository schema does not declare (out-of-band drift on learner_streaks,
-- learner_milestones and learner_badges). Re-adding NOT NULL is intentionally
-- unsafe because rows written after 0303 may hold NULL in those columns, and
-- the set of affected columns is discovered at apply time rather than fixed
-- here. The forward change is therefore an intentional no-op on rollback, as
-- for 0302. Columns, types and defaults are preserved; no destructive-exports
-- entry is required.
SELECT 1;
