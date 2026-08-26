-- DOWN migration for 0051_user_language_preferences
-- Reverses: src/server/db/migrations/0051_user_language_preferences.sql
DROP INDEX IF EXISTS "web_user_language_preferences_tenant_user_idx";
DROP TABLE IF EXISTS "web_user_language_preferences";
