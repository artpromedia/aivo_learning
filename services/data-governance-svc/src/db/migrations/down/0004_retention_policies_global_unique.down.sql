-- ============================================================================
-- DOWN migration for hand-written migration 0004_retention_policies_global_unique
-- Reverses: services/data-governance-svc/src/db/migrations/0004_retention_policies_global_unique.sql
-- ============================================================================
DROP INDEX IF EXISTS "idx_retention_policies_global_class";
