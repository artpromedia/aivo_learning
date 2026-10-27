-- Controlled rollback must export every table and removed support field first.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT n.nspname,c.relname FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE g.tgname='aivo_privacy_erasure_fence' AND NOT g.tgisinternal
 LOOP EXECUTE format('DROP TRIGGER aivo_privacy_erasure_fence ON %I.%I',t.nspname,t.relname); END LOOP;
END $$;
DROP FUNCTION IF EXISTS aivo_check_privacy_fence();
DROP TABLE IF EXISTS privacy_erasure_fences;
DROP TABLE IF EXISTS privacy_execution_jobs;
DROP TABLE IF EXISTS privacy_execution_policies;
DROP TABLE IF EXISTS billing_adjustment_cases;
DROP TABLE IF EXISTS billing_adjustment_policies;
DROP INDEX IF EXISTS impersonation_consent_active_idx;
DROP INDEX IF EXISTS impersonation_operation_unique;
ALTER TABLE impersonation_sessions DROP COLUMN IF EXISTS request_hash;
ALTER TABLE impersonation_sessions DROP COLUMN IF EXISTS operation_hash;
ALTER TABLE impersonation_sessions DROP COLUMN IF EXISTS actor_auth_session_id;
ALTER TABLE impersonation_sessions DROP COLUMN IF EXISTS consent_id;
