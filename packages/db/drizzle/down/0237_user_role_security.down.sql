-- Reverses 0237_user_role_security.
--
-- IRREVERSIBLE: PostgreSQL cannot drop a single enum value in place.
-- Restore path: verify no users row holds role = 'SECURITY'
-- (SELECT count(*) FROM users WHERE role = 'SECURITY'), then rebuild the
-- type — CREATE TYPE user_role_prev AS ENUM (…the 0236-era labels…);
-- ALTER TABLE users ALTER COLUMN role TYPE user_role_prev
--   USING role::text::user_role_prev; DROP TYPE user_role;
-- ALTER TYPE user_role_prev RENAME TO user_role. A stray label that no row
-- references is otherwise harmless, so the rebuild is only required when
-- strict schema parity with the previous release is being certified.

-- no-op: enum label removal requires the documented manual rebuild above.
SELECT 1;
