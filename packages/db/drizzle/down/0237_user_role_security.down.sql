-- Reverses 0237_user_role_security: rebuilds user_role without 'SECURITY'.
--
-- PostgreSQL cannot drop a single enum label in place, so this performs the
-- standard rebuild: rename the current type aside, create the previous
-- release's type under the original name, retype the one column that uses
-- it (users.role — user_roles.role is varchar by design), then drop the
-- renamed type. All four statements are transactional DDL.
--
-- Guard: a users row still holding SECURITY makes the USING cast fail with
-- an opaque error mid-rebuild, so refuse up front with an actionable one.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "users" WHERE "role"::text = 'SECURITY') THEN
    RAISE EXCEPTION '0237 down: users rows still hold role = SECURITY — reassign them before rolling back';
  END IF;
END
$$;

ALTER TYPE "user_role" RENAME TO "user_role_with_security";

-- Labels in the LIVE creation order of the previous release — 0000's seven,
-- then the append-only ADD VALUEs from 0002, 0016, 0041, 0063 and 0138 —
-- NOT the schema/enums.ts declaration order. pg_dump prints enum labels in
-- live order, and the migration-cycle gate diffs that dump against the
-- baseline byte-for-byte.
CREATE TYPE "user_role" AS ENUM (
  'PARENT',
  'LEARNER',
  'TEACHER',
  'CAREGIVER',
  'THERAPIST',
  'PLATFORM_ADMIN',
  'DISTRICT_ADMIN',
  'SALES',
  'MARKETING',
  'CUSTOMER_CARE',
  'SUPPORT',
  'FINANCE',
  'DEVOPS',
  'SPED_LEAD',
  'SCHOOL_ADMIN',
  'ENGINEERING',
  'NONPROFIT_ADMIN',
  'FOUNDATION_ADMIN'
);

ALTER TABLE "users"
  ALTER COLUMN "role" TYPE "user_role" USING "role"::text::"user_role";

DROP TYPE "user_role_with_security";
