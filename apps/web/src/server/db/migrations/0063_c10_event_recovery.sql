-- C10 — durable event publication recovery + atomic consumer claims + complete
-- dead-letter envelopes (events/bus.ts, events/durable.ts).
--
--  * event_log gains outbox bookkeeping: a row committed before the broker
--    publish (outage / restart) stays `pending` and is drained once the
--    REQUIRED transport contract is active. Existing rows are `local` (no
--    durable transport was required when they were written) — nothing is
--    re-published retroactively.
--  * event_consumer_claims replaces check-then-handle dedup with one atomic
--    conditional upsert per (consumer, event) plus a recoverable lease.
--  * event_dead_letters keeps the COMPLETE immutable envelope (subject_id,
--    source, occurred_at, envelope) so a replay never rebuilds the event with
--    an empty subjectId. Legacy rows are backfilled from event_log where the
--    original event is still present; rows with no recoverable envelope keep
--    '{}' and replay refuses them explicitly instead of guessing.
ALTER TABLE "event_log" ADD COLUMN IF NOT EXISTS "transport_status" text NOT NULL DEFAULT 'local';--> statement-breakpoint
ALTER TABLE "event_log" ADD COLUMN IF NOT EXISTS "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_log" ADD COLUMN IF NOT EXISTS "publish_attempts" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "event_log" ADD COLUMN IF NOT EXISTS "last_publish_error" text NOT NULL DEFAULT '';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_log_transport_pending_idx" ON "event_log" USING btree ("transport_status","occurred_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "event_consumer_claims" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"consumer_id" text NOT NULL,
	"event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"status" text DEFAULT 'claimed' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claim_token" text DEFAULT '' NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_expires_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text DEFAULT '' NOT NULL,
	"envelope" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_consumer_claim_uq" ON "event_consumer_claims" USING btree ("consumer_id","event_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_consumer_claim_status_idx" ON "event_consumer_claims" USING btree ("status","lease_expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_consumer_claim_tenant_idx" ON "event_consumer_claims" USING btree ("tenant_id","consumer_id");--> statement-breakpoint
ALTER TABLE "event_dead_letters" ADD COLUMN IF NOT EXISTS "subject_id" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "event_dead_letters" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "event_dead_letters" ADD COLUMN IF NOT EXISTS "occurred_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_dead_letters" ADD COLUMN IF NOT EXISTS "envelope" jsonb NOT NULL DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "event_dead_letters" ADD COLUMN IF NOT EXISTS "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_dead_letters" ADD COLUMN IF NOT EXISTS "resolution" text NOT NULL DEFAULT '';--> statement-breakpoint
-- Backfill legacy dead letters from the persisted event they were cut from.
UPDATE "event_dead_letters" d
SET "subject_id" = e."subject_id",
    "source" = e."source",
    "occurred_at" = e."occurred_at",
    "envelope" = jsonb_build_object(
      'id', e."id",
      'type', e."type",
      'tenantId', e."tenant_id",
      'subjectId', e."subject_id",
      'source', e."source",
      'payload', e."payload",
      'occurredAt', to_char(e."occurred_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
FROM "event_log" e
WHERE e."id" = d."event_id" AND e."tenant_id" = d."tenant_id" AND d."envelope" = '{}'::jsonb;--> statement-breakpoint
-- Collapse duplicate PENDING rows for one (consumer, event) onto the newest so
-- the partial unique index can hold; older duplicates are marked resolved with
-- an explicit resolution, never deleted.
UPDATE "event_dead_letters" d
SET "status" = 'resolved', "resolved_at" = now(), "resolution" = 'superseded_duplicate'
WHERE d."status" = 'pending'
  AND EXISTS (
    SELECT 1 FROM "event_dead_letters" n
    WHERE n."consumer_id" = d."consumer_id" AND n."event_id" = d."event_id" AND n."status" = 'pending'
      AND (n."created_at" > d."created_at" OR (n."created_at" = d."created_at" AND n."id" > d."id"))
  );--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_dead_letter_pending_uq" ON "event_dead_letters" USING btree ("consumer_id","event_id") WHERE "status" = 'pending';
