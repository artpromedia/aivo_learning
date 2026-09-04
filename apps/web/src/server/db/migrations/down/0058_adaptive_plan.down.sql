-- DOWN migration for 0058_adaptive_plan
-- Reverses: src/server/db/migrations/0058_adaptive_plan.sql
DROP TABLE IF EXISTS "web_retention_events";
DROP TABLE IF EXISTS "web_retention_checks";
DROP TABLE IF EXISTS "web_adaptive_plan_events";
DROP TABLE IF EXISTS "web_adaptive_daily_plans";
