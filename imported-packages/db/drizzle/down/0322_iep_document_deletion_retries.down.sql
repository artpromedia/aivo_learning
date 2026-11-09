-- DOWN migration for 0322_iep_document_deletion_retries.
-- Rollback exports retry metadata first (destructive-exports.json); original locators remain.
ALTER TABLE "iep_source_documents" DROP COLUMN "deletion_last_error";
ALTER TABLE "iep_source_documents" DROP COLUMN "deletion_next_retry_at";
ALTER TABLE "iep_source_documents" DROP COLUMN "deletion_attempts";
ALTER TABLE "iep_source_documents" DROP COLUMN "deletion_status";
