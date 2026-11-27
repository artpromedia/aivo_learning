ALTER TABLE "iep_source_documents" ADD COLUMN "private_family" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "sped_family_drafts"
  ADD COLUMN "source_ingestion_id" uuid,
  ADD COLUMN "source_review_hash" varchar(64);
--> statement-breakpoint
CREATE INDEX "sped_family_draft_upload_idx" ON "sped_family_drafts" ("tenant_id", "learner_id", "source_ingestion_id")
  WHERE "source_ingestion_id" IS NOT NULL;
