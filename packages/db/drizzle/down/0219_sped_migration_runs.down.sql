-- Reverse of 0219_sped_migration_runs.sql — drops the migration-run
-- machinery in reverse dependency order (children before parents).
DROP TABLE IF EXISTS "sped_migration_receipts";
DROP TABLE IF EXISTS "sped_migration_conflicts";
DROP TABLE IF EXISTS "sped_migration_runs";
