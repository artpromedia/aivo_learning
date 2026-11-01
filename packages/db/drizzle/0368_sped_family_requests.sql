-- B06: durable family requests on the IEP plane.
--
-- Until now "Request a change" was a device-local draft the family printed
-- and carried to school; nothing reached a case manager and nothing could be
-- tracked. A family request is its own resource, separate from staff
-- recommendations, consent decisions and signatures:
--   sped_family_requests        one row per request, optimistic `version`,
--                               idempotent create on (tenant, requester,
--                               client_request_id), authoritative reference
--   sped_family_request_events  append-only status history and messages,
--                               ordered by `seq`, idempotent per
--                               (request, client_request_id)
-- Text only: there is no attachment column until a scanned upload path exists.
CREATE TABLE IF NOT EXISTS "sped_family_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid,
  "version_id" uuid,
  "reference" varchar(20) NOT NULL,
  "requester_person_id" uuid NOT NULL,
  "requester_relationship" varchar(20) NOT NULL,
  "topic" varchar(20) NOT NULL,
  "concern" text NOT NULL,
  "evidence" text DEFAULT '' NOT NULL,
  "state" varchar(20) DEFAULT 'submitted' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "client_request_id" varchar(100) NOT NULL,
  "routed_to_person_id" uuid,
  "acknowledged_at" timestamp with time zone,
  "responded_at" timestamp with time zone,
  "withdrawn_at" timestamp with time zone,
  "closed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sped_family_requests_state_ck" CHECK ("state" IN ('submitted','acknowledged','in_review','responded','withdrawn','closed')),
  CONSTRAINT "sped_family_requests_topic_ck" CHECK ("topic" IN ('goal','support','service','child','meeting','other')),
  CONSTRAINT "sped_family_requests_relationship_ck" CHECK ("requester_relationship" IN ('guardian','self'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_family_requests_reference_uq" ON "sped_family_requests" USING btree ("reference");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_family_requests_client_uq" ON "sped_family_requests" USING btree ("tenant_id","requester_person_id","client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_family_requests_learner_idx" ON "sped_family_requests" USING btree ("tenant_id","learner_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_family_requests_routed_idx" ON "sped_family_requests" USING btree ("tenant_id","routed_to_person_id","state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_family_request_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "request_id" uuid NOT NULL REFERENCES "sped_family_requests"("id"),
  "seq" integer NOT NULL,
  "kind" varchar(30) NOT NULL,
  "actor_person_id" uuid NOT NULL,
  "actor_side" varchar(10) NOT NULL,
  "body" text,
  "from_state" varchar(20),
  "to_state" varchar(20) NOT NULL,
  "client_request_id" varchar(100),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sped_family_request_events_side_ck" CHECK ("actor_side" IN ('family','staff'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_family_request_events_seq_uq" ON "sped_family_request_events" USING btree ("request_id","seq");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_family_request_events_client_uq" ON "sped_family_request_events" USING btree ("request_id","client_request_id") WHERE "client_request_id" IS NOT NULL;
