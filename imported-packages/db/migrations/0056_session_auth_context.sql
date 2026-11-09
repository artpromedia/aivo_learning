-- Session authentication context (ninth red-team round).
-- (Hand-numbered companion of the journaled
-- packages/db/drizzle/0229_session_auth_context.sql — both are fully
-- idempotent so either order of application is safe.)
--
-- sessions.id becomes the stable `sid` claim carried by every access
-- token minted for the session (login, refresh, BFF re-mint), replacing
-- the raw-bearer sha256 binding that broke on legitimate token refresh.
-- The new columns persist the authentication context established at
-- login (provider / amr / acr / authenticated_at / mfa_at) so refresh
-- and re-mint preserve federated assurance instead of downgrading it.

BEGIN;

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS provider         VARCHAR(32);
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS amr              TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS acr              VARCHAR(16);
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS authenticated_at TIMESTAMP;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS mfa_at           TIMESTAMP;

COMMIT;
