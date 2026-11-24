DROP TRIGGER IF EXISTS prelearner_bind_school_grant ON prelearner_requests;
DROP FUNCTION IF EXISTS bind_prelearner_school_grant();
DROP VIEW IF EXISTS prelearner_school_team_current;

DROP TRIGGER IF EXISTS prelearner_manifest_no_rewrite ON prelearner_cycles;
DROP FUNCTION IF EXISTS prelearner_preserve_started_plan();

DROP TRIGGER IF EXISTS prelearner_receipt_no_rewrite ON prelearner_receipts;
DROP FUNCTION IF EXISTS prelearner_preserve_receipt();

DROP TABLE IF EXISTS prelearner_mutations;
DROP TABLE IF EXISTS prelearner_followups;
DROP TABLE IF EXISTS prelearner_links;
DROP TABLE IF EXISTS prelearner_receipts;
DROP TABLE IF EXISTS prelearner_drafts;
DROP INDEX IF EXISTS prelearner_one_coordinator_request;
DROP INDEX IF EXISTS prelearner_active_author;
DROP TABLE IF EXISTS prelearner_requests;
DROP INDEX IF EXISTS prelearner_active_source;
DROP TABLE IF EXISTS prelearner_cycles;
