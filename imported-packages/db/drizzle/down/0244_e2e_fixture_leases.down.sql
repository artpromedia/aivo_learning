-- ============================================================================
-- DOWN migration for journaled migration 0244_e2e_fixture_leases
-- Reverses: drizzle/0244_e2e_fixture_leases.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: purely additive forward migration (one standalone table
-- with no inbound references). The table holds only transient E2E lease rows,
-- which expire on their own and are re-acquired by the next lane, so dropping
-- it loses no durable state.
DROP INDEX IF EXISTS "e2e_fixture_leases_expires_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "e2e_fixture_leases";
