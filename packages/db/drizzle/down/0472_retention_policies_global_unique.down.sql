-- ============================================================================
-- DOWN migration for journaled migration 0472_retention_policies_global_unique
-- Reverses: drizzle/0472_retention_policies_global_unique.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- ============================================================================
-- Drops the partial unique index enforcing one global retention policy per
-- data_class. Reconciled duplicate rows cannot be un-merged on rollback.
DROP INDEX IF EXISTS "idx_retention_policies_global_class";
