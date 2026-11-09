-- Down migration for 0259_tutor_learning_plans.
DROP INDEX IF EXISTS "tutor_outcome_records_review_idx";
DROP INDEX IF EXISTS "tutor_outcome_records_learner_idx";
DROP INDEX IF EXISTS "tutor_outcome_records_session_idx";
DROP TABLE IF EXISTS "tutor_outcome_records";

DROP INDEX IF EXISTS "tutor_learning_plans_learner_idx";
DROP INDEX IF EXISTS "tutor_learning_plans_session_idx";
DROP INDEX IF EXISTS "tutor_learning_plans_plan_version_uq";
DROP TABLE IF EXISTS "tutor_learning_plans";
