DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON family_plan_trials;
DROP FUNCTION IF EXISTS start_family_plan_trial(uuid,uuid,uuid,text,text);
DROP TRIGGER IF EXISTS settle_family_trial ON learner_plan_assignments;
DROP FUNCTION IF EXISTS supersede_family_trial();
DROP VIEW IF EXISTS effective_learner_plan_assignments;
DROP TABLE IF EXISTS family_plan_trials;
