-- Correlation/causation ids are opaque strings per the @aivo/events
-- envelope contract (request-chain ids like Fastify req ids are not
-- uuids). The uuid type on sped_outbox rolled back EVERY event-publishing
-- iep-svc transaction on real Postgres (E2E defect D1: 22P02 on insert,
-- same tx as the domain write).
ALTER TABLE "sped_outbox" ALTER COLUMN "correlation_id" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "sped_outbox" ALTER COLUMN "causation_id" SET DATA TYPE text;
