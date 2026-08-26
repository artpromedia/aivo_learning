-- DOWN migration for 0051_product_analytics
-- Reverses: src/server/db/migrations/0051_product_analytics.sql
DROP TABLE IF EXISTS "analytics_experiment_assignments";
DROP TABLE IF EXISTS "analytics_experiments";
DROP TABLE IF EXISTS "product_analytics_events";
