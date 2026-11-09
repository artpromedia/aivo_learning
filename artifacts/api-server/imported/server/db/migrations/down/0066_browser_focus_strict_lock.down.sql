ALTER TABLE "browser_focus_sessions"
  DROP COLUMN IF EXISTS "released_by_role",
  DROP COLUMN IF EXISTS "released_by",
  DROP COLUMN IF EXISTS "release_requested_at",
  DROP COLUMN IF EXISTS "lesson_local",
  DROP COLUMN IF EXISTS "lock_mode";
