-- RT-08 sales workflow, part 2: orders and per-step fulfillment (admin-svc).
--
-- An order is opened by the customer's acceptance of an issued quote and
-- copies the priced terms it was accepted on. Commercial authorization
-- (payment confirmed or approved net terms) is recorded on the order; the
-- CHECK below makes it impossible for an order to leave `pending` without
-- one, and the trigger refuses a fulfillment step for an order that has
-- none, so capacity can never be minted before authorization.
--
-- An order is `new` (first contract), `expansion` (adds its seats to the
-- base order's contract) or `renewal` (a new term, and seat count, for the
-- base order's contract). A new customer without a tenant has it created by
-- the contract step; `customer_tenant_created` records that.
--
-- Fulfillment is one row per (order, step): contract, collaboration_limits,
-- seat_pool, entitlements, deployment. Each records its own state and
-- outcome; `generation` increments on an operator retry and keys the outbox
-- row that runs it, so a retry re-runs that step alone.
CREATE TABLE IF NOT EXISTS "sales_orders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reference" varchar(32) NOT NULL,
  "deal_id" uuid NOT NULL REFERENCES "sales_deals"("id") ON DELETE RESTRICT,
  "quote_id" uuid NOT NULL REFERENCES "sales_quotes"("id") ON DELETE RESTRICT,
  "status" varchar(24) DEFAULT 'pending' NOT NULL,
  "kind" varchar(16) DEFAULT 'new' NOT NULL,
  "base_order_id" uuid REFERENCES "sales_orders"("id"),
  "seats" integer NOT NULL,
  "currency" varchar(3) NOT NULL,
  "total_minor" bigint NOT NULL,
  "unit_minor" integer NOT NULL,
  "term_start" date NOT NULL,
  "term_end" date NOT NULL,
  "billing" varchar(20) NOT NULL,
  "collaboration_limits" jsonb NOT NULL,
  "authorization_kind" varchar(16),
  "authorization_evidence" varchar(32),
  "authorized_at" timestamp with time zone,
  "authorized_by" varchar(128),
  "authorization_reference" varchar(128),
  "authorization_note" text,
  "customer_tenant_id" uuid REFERENCES "tenants"("id"),
  "customer_tenant_created" boolean DEFAULT false NOT NULL,
  "new_tenant" jsonb,
  "enterprise_contract_id" uuid REFERENCES "enterprise_contracts"("id"),
  "fulfillment_requested_at" timestamp with time zone,
  "fulfillment_requested_by" varchar(128),
  "fulfillment_operation_id" varchar(128),
  "activated_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone,
  "cancelled_by" varchar(128),
  "cancel_reason" text,
  "suspended_at" timestamp with time zone,
  "suspended_by" varchar(128),
  "suspension_reason" text,
  "resumed_at" timestamp with time zone,
  "version" integer DEFAULT 1 NOT NULL,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sales_orders_status_check"
    CHECK ("status" IN ('pending', 'commercially_authorized', 'provisioning', 'active', 'partially_failed', 'suspended', 'expired', 'cancelled')),
  CONSTRAINT "sales_orders_authorization_kind_check"
    CHECK ("authorization_kind" IS NULL OR "authorization_kind" IN ('payment', 'net_terms')),
  CONSTRAINT "sales_orders_authorization_pair_check"
    CHECK (("authorization_kind" IS NULL) = ("authorized_at" IS NULL)),
  CONSTRAINT "sales_orders_authorized_before_fulfillment_check"
    CHECK ("status" IN ('pending', 'cancelled', 'expired') OR "authorized_at" IS NOT NULL),
  CONSTRAINT "sales_orders_seats_check" CHECK ("seats" > 0),
  CONSTRAINT "sales_orders_kind_check" CHECK ("kind" IN ('new', 'expansion', 'renewal')),
  CONSTRAINT "sales_orders_base_order_check" CHECK (("kind" = 'new') = ("base_order_id" IS NULL)),
  CONSTRAINT "sales_orders_authorization_evidence_check"
    CHECK ("authorization_evidence" IS NULL OR "authorization_evidence" IN ('attestation', 'stripe_invoice'))
);
--> statement-breakpoint
ALTER TABLE "sales_deals" DROP CONSTRAINT IF EXISTS "sales_deals_base_order_fk";
--> statement-breakpoint
ALTER TABLE "sales_deals" ADD CONSTRAINT "sales_deals_base_order_fk"
  FOREIGN KEY ("base_order_id") REFERENCES "sales_orders"("id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_orders_reference_uq" ON "sales_orders" ("reference");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_orders_deal_uq" ON "sales_orders" ("deal_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_orders_quote_uq" ON "sales_orders" ("quote_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sales_orders_customer_tenant" ON "sales_orders" ("customer_tenant_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sales_fulfillment_steps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "sales_orders"("id") ON DELETE RESTRICT,
  "step" varchar(32) NOT NULL,
  "state" varchar(16) DEFAULT 'pending' NOT NULL,
  "generation" integer DEFAULT 1 NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "error_code" varchar(64),
  "last_error" text,
  "retryable" boolean DEFAULT false NOT NULL,
  "outcome" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sales_fulfillment_steps_step_check"
    CHECK ("step" IN ('contract', 'collaboration_limits', 'seat_pool', 'entitlements', 'deployment')),
  CONSTRAINT "sales_fulfillment_steps_state_check" CHECK ("state" IN ('pending', 'done', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sales_fulfillment_steps_order_step_uq"
  ON "sales_fulfillment_steps" ("order_id", "step");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "sales_fulfillment_requires_authorization"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "sales_orders" o WHERE o."id" = NEW."order_id" AND o."authorized_at" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'sales_fulfillment_steps: order % has no commercial authorization', NEW."order_id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sales_fulfillment_requires_authorization" ON "sales_fulfillment_steps";
--> statement-breakpoint
CREATE TRIGGER "sales_fulfillment_requires_authorization" BEFORE INSERT ON "sales_fulfillment_steps"
  FOR EACH ROW EXECUTE FUNCTION "sales_fulfillment_requires_authorization"();
