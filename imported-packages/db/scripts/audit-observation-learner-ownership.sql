-- ============================================================================
-- A05 preflight/audit — IEP observation ↔ learner ownership integrity.
--
-- READ-ONLY. Detects historical `sped_goal_observations` rows whose linked
-- plan or goal belongs to a DIFFERENT learner than the observation, and
-- source-event keys reused across learners. These are exactly the mixed-child
-- rows the pre-fix ingestion path (services/iep-svc/src/lib/evidence-ingestion.ts,
-- before the plan/replay learner-binding fix) could have written.
--
-- This script NEVER deletes, relabels, or fabricates. It only reports, so the
-- IEP team can resolve each row through the legal correction/exclusion path
-- (never a silent rewrite). Run before enabling the DB-level composite
-- ownership constraint so validation cannot fail on legacy rows.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f audit-observation-learner-ownership.sql
-- ============================================================================

\echo '== 1. Observations whose PLAN belongs to another learner =='
SELECT o.id AS observation_id,
       o.tenant_id,
       o.learner_id AS observation_learner,
       o.plan_id,
       p.learner_id AS plan_learner,
       o.source_event_id
FROM sped_goal_observations o
JOIN sped_iep_plans p ON p.id = o.plan_id
WHERE o.plan_id IS NOT NULL
  AND p.learner_id <> o.learner_id
ORDER BY o.tenant_id, o.learner_id;

\echo '== 2. Observations whose GOAL belongs to another learner =='
SELECT o.id AS observation_id,
       o.tenant_id,
       o.learner_id AS observation_learner,
       o.goal_id,
       g.learner_id AS goal_learner,
       o.source_event_id
FROM sped_goal_observations o
JOIN sped_goals g ON g.id = o.goal_id
WHERE o.goal_id IS NOT NULL
  AND g.learner_id <> o.learner_id
ORDER BY o.tenant_id, o.learner_id;

\echo '== 3. source_event_id reused across MULTIPLE learners within one tenant =='
SELECT tenant_id,
       source_event_id,
       count(DISTINCT learner_id) AS distinct_learners,
       array_agg(DISTINCT learner_id) AS learners
FROM sped_goal_observations
GROUP BY tenant_id, source_event_id
HAVING count(DISTINCT learner_id) > 1
ORDER BY distinct_learners DESC;

\echo '== Summary counts (0 in all three = clean) =='
SELECT
  (SELECT count(*) FROM sped_goal_observations o
     JOIN sped_iep_plans p ON p.id = o.plan_id
     WHERE o.plan_id IS NOT NULL AND p.learner_id <> o.learner_id)  AS plan_learner_mismatches,
  (SELECT count(*) FROM sped_goal_observations o
     JOIN sped_goals g ON g.id = o.goal_id
     WHERE o.goal_id IS NOT NULL AND g.learner_id <> o.learner_id)  AS goal_learner_mismatches,
  (SELECT count(*) FROM (
     SELECT 1 FROM sped_goal_observations
     GROUP BY tenant_id, source_event_id
     HAVING count(DISTINCT learner_id) > 1) x)                       AS cross_learner_event_keys;
