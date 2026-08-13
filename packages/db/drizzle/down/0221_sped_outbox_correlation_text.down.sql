-- Reverse of 0221_sped_outbox_correlation_text.sql. The USING cast fails
-- loudly if non-uuid correlation ids exist (they will, once real traffic
-- has flowed) — that is the correct behavior for a reviewed down: this
-- migration is only cleanly reversible before such rows are written.
ALTER TABLE "sped_outbox" ALTER COLUMN "correlation_id" SET DATA TYPE uuid USING "correlation_id"::uuid;--> statement-breakpoint
ALTER TABLE "sped_outbox" ALTER COLUMN "causation_id" SET DATA TYPE uuid USING "causation_id"::uuid;
