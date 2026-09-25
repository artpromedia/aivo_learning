-- C3 — make browser lesson-lock authority server-side.
ALTER TABLE "browser_focus_sessions"
  ADD COLUMN IF NOT EXISTS "lock_mode" text NOT NULL DEFAULT 'save_and_exit',
  ADD COLUMN IF NOT EXISTS "lesson_local" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "release_requested_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "released_by" text,
  ADD COLUMN IF NOT EXISTS "released_by_role" text;
