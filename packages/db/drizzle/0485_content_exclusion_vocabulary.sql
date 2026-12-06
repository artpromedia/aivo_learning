-- DB-14 (DV18; audit SF6, TM9; decisions 8 and D16): per-learner topic
-- exclusions accept a parent's decision, and the topic is a closed list.
--
-- learner_whole_learner_exclusions already holds IEP and 504 team decisions
-- for the whole-learner health and SEL policy (0384; topics from
-- WHOLE_LEARNER_TOPICS in packages/db/src/whole-learner-policy/vocab.ts).
-- D16 adds the content topics a parent or a team can withhold for one
-- learner (CONTENT_TOPICS in
-- packages/aivo-intelligence-contracts/src/learner-support.ts). Both closed
-- lists are allowed, and nothing else. A reader that wants one vocabulary
-- filters on it.
--
--   * source: parent, iep_team, 504_team (CONTENT_EXCLUSION_SOURCES).
--   * topic: the eight D16 content topics or the seven whole-learner topics.
--
-- If a stored row already holds another topic, the migration stops and names
-- the count, changing nothing: an unknown topic is a decision someone has to
-- map, not one to drop.
DO $$
DECLARE bad integer;
BEGIN
  SELECT count(*) INTO bad FROM "learner_whole_learner_exclusions"
   WHERE "topic" NOT IN (
     'food_and_eating', 'body_and_weight', 'death_and_grief', 'suicide_and_self_harm',
     'abuse_and_personal_safety', 'family_structure', 'romance', 'violence',
     'feelings_checkin', 'mental_health_literacy', 'human_growth_puberty', 'relationships_sexual_health',
     'substance_use', 'personal_safety_abuse_prevention', 'nutrition_general'
   );
  IF bad > 0 THEN
    RAISE EXCEPTION '0485_content_exclusion_vocabulary: % learner_whole_learner_exclusions row(s) hold a topic outside D16 and the whole-learner list; map them first', bad;
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "learner_whole_learner_exclusions" DROP CONSTRAINT IF EXISTS "learner_whole_learner_exclusions_source_check";
--> statement-breakpoint
ALTER TABLE "learner_whole_learner_exclusions" ADD CONSTRAINT "learner_whole_learner_exclusions_source_check"
  CHECK ("source" IN ('parent', 'iep_team', '504_team'));
--> statement-breakpoint
ALTER TABLE "learner_whole_learner_exclusions" DROP CONSTRAINT IF EXISTS "chk_learner_whole_learner_exclusions_topic";
--> statement-breakpoint
ALTER TABLE "learner_whole_learner_exclusions" ADD CONSTRAINT "chk_learner_whole_learner_exclusions_topic"
  CHECK ("topic" IN (
    'food_and_eating', 'body_and_weight', 'death_and_grief', 'suicide_and_self_harm',
    'abuse_and_personal_safety', 'family_structure', 'romance', 'violence',
    'feelings_checkin', 'mental_health_literacy', 'human_growth_puberty', 'relationships_sexual_health',
    'substance_use', 'personal_safety_abuse_prevention', 'nutrition_general'
  ));
