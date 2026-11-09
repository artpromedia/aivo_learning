-- DOWN migration for 0053_learner_analytics
-- Reverses: src/server/db/migrations/0053_learner_analytics.sql
DROP TABLE IF EXISTS "web_learner_events";
