-- Export care_support_evidence before destructive rollback (registered in
-- destructive-exports.json). Audit entries remain as the receipt history.
DROP TABLE IF EXISTS "care_support_evidence";
--> statement-breakpoint
DROP FUNCTION IF EXISTS "care_support_evidence_reject_update"();

