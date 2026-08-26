-- 0237_user_role_security
--
-- Adds the SECURITY platform role to the user_role enum. @aivo/security has
-- carried SECURITY in Role / PLATFORM_ADMIN_ROLES with real grants
-- (incident response, impersonation.start) since the capability policy
-- landed, but the DB enum never did — so no user row could actually hold
-- the role. Caught by the release-certification identity matrix (Prompt 6,
-- item 3: "specialized platform roles").
--
-- ADD VALUE cannot run inside a transaction block on older Postgres; the
-- migrator runs each statement separately, and IF NOT EXISTS makes reruns
-- safe.

ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'SECURITY';
