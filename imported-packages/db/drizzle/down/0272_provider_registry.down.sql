-- Down migration for 0272_provider_registry.
DROP TABLE IF EXISTS "integration_provider_test_receipts";
DROP TABLE IF EXISTS "integration_provider_versions";
DROP TABLE IF EXISTS "integration_providers";
