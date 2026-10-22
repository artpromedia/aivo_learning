-- DOWN migration for journaled migration 0332_profile_support_delivery
-- Reverses: drizzle/0332_profile_support_delivery.sql
-- LOSSY for the support plan snapshots only: the instruction contract (which
-- also carries `supports` on v2 contracts), the session's support ledger in
-- lesson_sessions.session_data and the delivery events in lesson_shell_events
-- are untouched, so the record survives a rollback in those owners.
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "support_readiness";
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "support_requirements";
