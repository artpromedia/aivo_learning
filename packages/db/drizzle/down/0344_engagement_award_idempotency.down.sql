-- DOWN migration for journaled migration 0344_engagement_award_idempotency
-- Reverses: drizzle/0344_engagement_award_idempotency.sql
-- Index drops only — no rows are destroyed by this down. The duplicate badge
-- and leaderboard rows the UP migration deleted were artifacts of the races
-- the indexes close; they are not restored (rolled-back code tolerates their
-- absence, it merely becomes able to produce new ones again).
DROP INDEX IF EXISTS "leaderboard_learner_scope_null_uidx";
--> statement-breakpoint
DROP INDEX IF EXISTS "badges_learner_badge_type_uidx";
