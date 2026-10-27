-- DOWN migration for journaled migration 0342_xp_policies_lesson_rewards
-- Reverses: drizzle/0342_xp_policies_lesson_rewards.sql
-- LOSSY: XP policy tuning rows, the session provenance on xp_events and the
-- quest graph-skill bindings are dropped. Rolled-back code never reads them;
-- xp rows themselves are kept, so no award history is lost.
DROP INDEX IF EXISTS "xp_events_learner_event_session_uidx";
--> statement-breakpoint
ALTER TABLE "xp_events" DROP COLUMN IF EXISTS "source_session_id";
--> statement-breakpoint
ALTER TABLE "quests" DROP COLUMN IF EXISTS "graph_skill_ids";
--> statement-breakpoint
ALTER TABLE "quests" DROP COLUMN IF EXISTS "tutor_slug";
--> statement-breakpoint
DROP INDEX IF EXISTS "xp_policies_tenant_event_uidx";
--> statement-breakpoint
DROP TABLE IF EXISTS "xp_policies";
