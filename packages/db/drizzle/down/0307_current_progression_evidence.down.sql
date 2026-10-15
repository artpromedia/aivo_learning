-- Export learning_response_evidence before rollback: observations cannot be recreated from scores.
DROP VIEW IF EXISTS learning_current_skill_evidence;
DROP TABLE IF EXISTS learning_response_evidence;
DROP FUNCTION IF EXISTS enforce_learning_evidence_owner();
