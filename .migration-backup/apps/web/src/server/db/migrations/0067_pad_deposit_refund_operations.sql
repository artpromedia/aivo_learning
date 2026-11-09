-- B05: AIVO Pad deposit refunds become one service-owned, provider-aware
-- operation. A reservation's refund is persisted BEFORE the PSP is called,
-- keyed on one stable identity per reservation (unique reservation_id), and
-- only a provider-confirmed result may set the reservation to `refunded`.
-- pad_reservations.status gains `refund_pending` (claimed, waiting on provider
-- truth); its other values are unchanged.
CREATE TABLE IF NOT EXISTS "pad_deposit_refunds" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "reservation_id" text NOT NULL,
  -- Bound to the stored deposit at claim time; never client-supplied.
  "amount_cents" integer NOT NULL,
  "currency" text NOT NULL,
  "gateway" text NOT NULL,
  "payment_ref" text NOT NULL,
  -- requested | pending | succeeded | failed | reconciling | unverified
  "status" text DEFAULT 'requested' NOT NULL,
  "attempt_count" integer DEFAULT 0 NOT NULL,
  "idempotency_key" text DEFAULT '' NOT NULL,
  "provider_refund_id" text DEFAULT '' NOT NULL,
  "failure_reason" text DEFAULT '' NOT NULL,
  "sandbox" boolean DEFAULT false NOT NULL,
  -- parent | operator | legacy
  "requested_via" text DEFAULT '' NOT NULL,
  "requested_by_actor_id" text DEFAULT '' NOT NULL,
  "requested_by_role" text DEFAULT '' NOT NULL,
  "reason" text DEFAULT '' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "reconcile_lease_until" timestamp with time zone,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_attempt_at" timestamp with time zone,
  "confirmed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pad_deposit_refund_reservation_uq" ON "pad_deposit_refunds" USING btree ("reservation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pad_deposit_refund_status_idx" ON "pad_deposit_refunds" USING btree ("tenant_id","status","updated_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pad_deposit_refund_attempts" (
  "id" text PRIMARY KEY NOT NULL,
  "refund_id" text NOT NULL,
  "attempt_no" integer NOT NULL,
  "idempotency_key" text NOT NULL,
  -- request | reconcile
  "kind" text DEFAULT 'request' NOT NULL,
  "actor_id" text DEFAULT '' NOT NULL,
  "actor_role" text DEFAULT '' NOT NULL,
  -- sent | succeeded | pending | failed | unknown | not_found | unsupported
  "outcome" text DEFAULT 'sent' NOT NULL,
  "provider_refund_id" text DEFAULT '' NOT NULL,
  "failure_reason" text DEFAULT '' NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pad_deposit_refund_attempt_refund_idx" ON "pad_deposit_refund_attempts" USING btree ("refund_id","started_at");
--> statement-breakpoint
-- Historical rows already marked refunded carry no provider evidence: the
-- platform-admin handler flipped status without a PSP refund. Record them as
-- `unverified` legacy operations (never `succeeded`) so reads show the
-- uncertainty and the historical audit can attach evidence. No refund is sent.
INSERT INTO "pad_deposit_refunds" (
  "id", "tenant_id", "reservation_id", "amount_cents", "currency", "gateway",
  "payment_ref", "status", "attempt_count", "idempotency_key", "requested_via",
  "requested_at", "confirmed_at", "created_at", "updated_at"
)
SELECT
  'legacy-' || r."id", r."tenant_id", r."id", r."amount_cents", r."currency", r."gateway",
  r."gateway_ref", 'unverified', 0, 'pad-refund:' || r."code", 'legacy',
  coalesce(r."refunded_at", r."updated_at"), NULL, now(), now()
FROM "pad_reservations" r
WHERE r."status" = 'refunded'
ON CONFLICT DO NOTHING;
