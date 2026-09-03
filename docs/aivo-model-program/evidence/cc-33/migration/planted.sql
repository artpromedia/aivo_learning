\set ON_ERROR_STOP 0
\echo CONTROL 1: deterministic decision row accepted
INSERT INTO adaptive_next_action_decisions (tenant_id, learner_id, lesson_session_id, subject_id, tutor_key, selection_method, sequencer_version, planner_version, delivery_level, grade_target)
VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'math', 'tutor', 'deterministic-scorer', 'skill-sequencer/2.1.0', 'adaptive-lesson-planner/1.4.0', '2', '4');
\echo DEFECT 1: learned-ranker-active selection method (expect ERROR)
INSERT INTO adaptive_next_action_decisions (tenant_id, learner_id, lesson_session_id, subject_id, tutor_key, selection_method, sequencer_version, planner_version, delivery_level, grade_target)
VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'math', 'tutor', 'learned-ranker-active', 'skill-sequencer/2.1.0', 'adaptive-lesson-planner/1.4.0', '2', '4');
\echo DEFECT 2: aivo-policy as planner version (expect ERROR)
INSERT INTO adaptive_next_action_decisions (tenant_id, learner_id, lesson_session_id, subject_id, tutor_key, selection_method, sequencer_version, planner_version, delivery_level, grade_target)
VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'math', 'tutor', 'deterministic-scorer', 'skill-sequencer/2.1.0', 'aivo-policy-ranker/2.0.0+abc', '2', '4');
\echo DEFECT 3: update an existing decision to learned-ranker-active (expect ERROR)
UPDATE adaptive_next_action_decisions SET selection_method = 'learned-ranker-active' WHERE selection_method = 'deterministic-scorer';
\echo DEFECT 4: aivo-policy as the selecting policy of an outcome (expect ERROR)
INSERT INTO adaptive_policy_outcomes (tenant_id, learner_id, lesson_session_id, outcome_kind, policy_version)
VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'completed', 'aivo-policy-ranker/2.0.0+abc');
\echo CONTROL 2: deterministic outcome accepted
INSERT INTO adaptive_policy_outcomes (tenant_id, learner_id, lesson_session_id, outcome_kind, policy_version)
VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'completed', 'deterministic-scorer/2.1.0');
\echo CONTROL 3: aivo-policy action ranking row accepted
INSERT INTO shadow_model_estimates (tenant_id, learner_id, skill_id, model_id, model_version, artifact_digest, feature_schema_version, skill_graph_version, estimate_kind, input_window_hash, window_until, estimate_p, estimate, stage, owner_disposition, comparison, provenance, reason_codes, outcome, produced_at)
VALUES (gen_random_uuid(), gen_random_uuid(), 'skill-a', 'aivo-policy', 'aivo-policy-ranker/2.0.0+abc', 'sha256:' || repeat('a', 64), 'aivo-policy-features/2.0.0', 'sha256:' || repeat('b', 64), 'action_ranking', 'sha256:' || repeat('c', 64), now(), 0.61, '{"ranked":[{"rank":0,"skillId":"skill-a","score":1.2,"probability":0.61}]}', 'shadow', 'compared', '{"plannerSelected":"skill-b","agreesWithPlanner":false,"plannerChoiceRank":1}', '{"rankerVersion":"aivo-policy-ranker/2.0.0+abc","executes":false}', '["disagrees-with-planner"]', 'estimated', now());
\echo DEFECT 5: aivo-policy row with estimate_kind mastery_estimate (expect ERROR)
INSERT INTO shadow_model_estimates (tenant_id, learner_id, skill_id, model_id, model_version, artifact_digest, feature_schema_version, skill_graph_version, estimate_kind, input_window_hash, window_until, estimate_p, stage, owner_disposition, outcome, produced_at)
VALUES (gen_random_uuid(), gen_random_uuid(), 'skill-a', 'aivo-policy', 'v', 'sha256:' || repeat('a', 64), 'aivo-policy-features/2.0.0', 'sha256:' || repeat('b', 64), 'mastery_estimate', 'sha256:' || repeat('d', 64), now(), 0.5, 'shadow', 'compared', 'estimated', now());
\echo DEFECT 6: aivo-policy row at a traffic stage (expect ERROR)
INSERT INTO shadow_model_estimates (tenant_id, learner_id, skill_id, model_id, model_version, artifact_digest, feature_schema_version, skill_graph_version, estimate_kind, input_window_hash, window_until, estimate_p, stage, owner_disposition, outcome, produced_at)
VALUES (gen_random_uuid(), gen_random_uuid(), 'skill-a', 'aivo-policy', 'v', 'sha256:' || repeat('a', 64), 'aivo-policy-features/2.0.0', 'sha256:' || repeat('b', 64), 'action_ranking', 'sha256:' || repeat('e', 64), now(), 0.5, 'canary', 'compared', 'estimated', now());
\echo DEFECT 7: served_by aivo-policy (expect ERROR)
INSERT INTO shadow_model_estimates (tenant_id, learner_id, skill_id, model_id, model_version, artifact_digest, feature_schema_version, skill_graph_version, estimate_kind, input_window_hash, window_until, estimate_p, stage, served_by, owner_disposition, outcome, produced_at)
VALUES (gen_random_uuid(), gen_random_uuid(), 'skill-a', 'aivo-policy', 'v', 'sha256:' || repeat('a', 64), 'aivo-policy-features/2.0.0', 'sha256:' || repeat('b', 64), 'action_ranking', 'sha256:' || repeat('f', 64), now(), 0.5, 'shadow', 'aivo-policy', 'compared', 'estimated', now());
\echo DEFECT 8: learnerId key inside the comparison JSON (expect ERROR)
INSERT INTO shadow_model_estimates (tenant_id, learner_id, skill_id, model_id, model_version, artifact_digest, feature_schema_version, skill_graph_version, estimate_kind, input_window_hash, window_until, estimate_p, stage, owner_disposition, comparison, outcome, produced_at)
VALUES (gen_random_uuid(), gen_random_uuid(), 'skill-a', 'aivo-policy', 'v', 'sha256:' || repeat('a', 64), 'aivo-policy-features/2.0.0', 'sha256:' || repeat('b', 64), 'action_ranking', 'sha256:' || repeat('0', 64), now(), 0.5, 'shadow', 'compared', '{"learnerId":"u-1"}', 'estimated', now());
\echo DEFECT 9: mutate an immutable column on the policy row (expect ERROR)
UPDATE shadow_model_estimates SET estimate_p = 0.99 WHERE model_id = 'aivo-policy';
\echo CONTROL 4: withdraw the policy row (allowed)
UPDATE shadow_model_estimates SET withdrawn_at = now(), withdrawn_reason = 'rollback' WHERE model_id = 'aivo-policy';
\echo DEFECT 10: shadow writer role cannot insert a decision (expect ERROR)
SET ROLE aivo_policy_shadow_writer;
INSERT INTO adaptive_next_action_decisions (tenant_id, learner_id, lesson_session_id, subject_id, tutor_key, selection_method, sequencer_version, planner_version, delivery_level, grade_target)
VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'math', 'tutor', 'deterministic-scorer', 'skill-sequencer/2.1.0', 'adaptive-lesson-planner/1.4.0', '2', '4');
RESET ROLE;
\echo CONTROL 5: rows present
SELECT 'CONTROL 5 counts' AS c, (SELECT count(*) FROM adaptive_next_action_decisions) AS decisions, (SELECT count(*) FROM adaptive_policy_outcomes) AS outcomes, (SELECT count(*) FROM shadow_model_estimates WHERE model_id = 'aivo-policy') AS policy_rows;
DELETE FROM shadow_model_estimates; DELETE FROM adaptive_policy_outcomes; DELETE FROM adaptive_next_action_decisions;
