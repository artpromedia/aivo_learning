-- DOWN migration for journaled migration 0329_learner_voice
-- Reverses: drizzle/0329_learner_voice.sql
-- LOSSY: learner goals, reflections, support-card revisions, shares and
-- review items are dropped; migrate-down exports them first. Disable
-- learnerVoice first. Review items already routed to accommodation change
-- requests / notification tasks remain with those owners.
DROP TABLE IF EXISTS "learner_voice_review_items";
DROP TABLE IF EXISTS "learner_voice_shares";
DROP TABLE IF EXISTS "learner_support_card_revisions";
DROP TABLE IF EXISTS "learner_reflections";
DROP TABLE IF EXISTS "learner_voice_goals";
