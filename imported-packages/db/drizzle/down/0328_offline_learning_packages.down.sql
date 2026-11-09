-- DOWN migration for journaled migration 0328_offline_learning_packages
-- Reverses: drizzle/0328_offline_learning_packages.sql
-- LOSSY: the package catalog, device grants and reconciliation ledger are
-- dropped; migrate-down exports them first. Disable offlineLearningPackages
-- first. Devices still holding a package learn on next contact that the
-- grant is unknown, which the client treats as revoked (purge, keep queued
-- work for review). Rollback cannot reach a disconnected device.
-- The lesson_sessions rows grants were bound to are kept.
DROP TABLE IF EXISTS "offline_reconciliation_ops";
DROP TABLE IF EXISTS "offline_package_grants";
DROP TABLE IF EXISTS "offline_package_assets";
DROP TABLE IF EXISTS "offline_packages";
