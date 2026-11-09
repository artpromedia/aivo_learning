-- ============================================================================
-- DOWN migration for journaled migration 0305_classrooms_tenant_not_null
-- Reverses: drizzle/0305_classrooms_tenant_not_null.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: 0305 only re-asserts NOT NULL constraints that 0304
-- already sets wherever it runs in full (and that 0002 declares for
-- school_id). Relaxing them would loosen the repository schema, so this
-- rollback is intentionally a no-op. No data is destroyed and no
-- destructive-exports entry is required.
SELECT 1;
