-- M05 durable intake — contact_submissions gains a client-minted idempotency
-- key and a visitor-facing reference.
--
-- The public discovery / partner-enquiry intake mints one key per mounted form
-- and resends it on every retry. The UNIQUE partial index (not a check-then-
-- insert) is what keeps a replay from landing a second row: comms-svc answers
-- the resulting 23505 with the ORIGINAL row's reference and duplicate:true.
-- Keys are scoped per submission type; rows without a key (contact form,
-- newsletter, pre-migration leads) stay unconstrained.
ALTER TABLE "contact_submissions" ADD COLUMN "idempotency_key" varchar(64);--> statement-breakpoint
ALTER TABLE "contact_submissions" ADD COLUMN "reference" varchar(32);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "contact_submissions_type_idempotency_uq"
  ON "contact_submissions" ("type", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;
