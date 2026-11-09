-- N5: source metadata remains the durable object-deletion inventory until confirmed.
ALTER TABLE "iep_source_documents" ADD COLUMN "deletion_status" varchar(16) NOT NULL DEFAULT 'pending';
--> statement-breakpoint
ALTER TABLE "iep_source_documents" ADD COLUMN "deletion_attempts" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "iep_source_documents" ADD COLUMN "deletion_next_retry_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "iep_source_documents" ADD COLUMN "deletion_last_error" varchar(64);
--> statement-breakpoint
-- Historical tombstones are unverified, not retroactively certified physical deletions.
UPDATE "iep_source_documents" SET "deletion_status" = 'review' WHERE "deleted_at" IS NOT NULL;
