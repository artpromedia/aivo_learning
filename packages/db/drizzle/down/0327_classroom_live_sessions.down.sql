-- DOWN migration for journaled migration 0327_classroom_live_sessions
-- Reverses: drizzle/0327_classroom_live_sessions.sql
-- LOSSY: co-teacher scope, instructional groups, live session/command/help
-- ledgers are dropped; migrate-down exports them first. End every live
-- classroom session and disable classroomLiveSessions first. Learners' own
-- lesson sessions (lesson_sessions) are untouched and remain resumable.
DROP TABLE IF EXISTS "classroom_help_requests";
DROP TABLE IF EXISTS "classroom_session_commands";
DROP TABLE IF EXISTS "classroom_session_participants";
DROP TABLE IF EXISTS "classroom_live_sessions";
DROP TABLE IF EXISTS "instructional_group_members";
DROP TABLE IF EXISTS "instructional_groups";
DROP TABLE IF EXISTS "classroom_co_teachers";
