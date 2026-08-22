-- Down migration for 0056_session_auth_context.sql: drop the session
-- authentication-context columns. Sessions revert to minting context-free
-- access tokens (no sid/amr/acr/auth_time preservation on refresh).

BEGIN;

ALTER TABLE sessions DROP COLUMN IF EXISTS mfa_at;
ALTER TABLE sessions DROP COLUMN IF EXISTS authenticated_at;
ALTER TABLE sessions DROP COLUMN IF EXISTS acr;
ALTER TABLE sessions DROP COLUMN IF EXISTS amr;
ALTER TABLE sessions DROP COLUMN IF EXISTS provider;

COMMIT;
