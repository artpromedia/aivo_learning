DROP INDEX IF EXISTS "sped_family_draft_upload_idx";
--> statement-breakpoint
ALTER TABLE "sped_family_drafts" DROP COLUMN IF EXISTS "source_review_hash", DROP COLUMN IF EXISTS "source_ingestion_id";

--> statement-breakpoint
ALTER TABLE "iep_source_documents" DROP COLUMN "private_family";
