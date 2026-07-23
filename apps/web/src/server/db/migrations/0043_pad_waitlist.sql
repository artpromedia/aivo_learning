-- AIVO Pad waitlist + refundable reservation deposits (design_handoff_aivo_pad).
-- Public marketing intake: waitlist sign-ups (deduped on normalized email → 409)
-- and deposit reservations whose status (created → held → refunded) feeds the
-- parent-billing deposits panel and the platform-admin waitlist page.
CREATE TABLE IF NOT EXISTS "pad_waitlist_signups" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "product_id" text DEFAULT 'aivo-pad' NOT NULL,
  "first_name" text DEFAULT '' NOT NULL,
  "last_name" text DEFAULT '' NOT NULL,
  "email" text NOT NULL,
  "email_norm" text NOT NULL,
  "country" text DEFAULT '' NOT NULL,
  "relationship" text DEFAULT '' NOT NULL,
  "organization" text DEFAULT '' NOT NULL,
  "preferred_color" text DEFAULT '' NOT NULL,
  "estimated_quantity" text DEFAULT '' NOT NULL,
  "intended_use" text DEFAULT '' NOT NULL,
  "comments" text DEFAULT '' NOT NULL,
  "marketing_consent" boolean DEFAULT false NOT NULL,
  "marketing_source" text DEFAULT '' NOT NULL,
  "plan" text DEFAULT 'free' NOT NULL,
  "source" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "locale" text DEFAULT 'en-US' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pad_waitlist_email_uq" ON "pad_waitlist_signups" USING btree ("tenant_id","product_id","email_norm");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pad_waitlist_created_idx" ON "pad_waitlist_signups" USING btree ("tenant_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pad_reservations" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "code" text NOT NULL,
  "signup_id" text DEFAULT '' NOT NULL,
  "email" text NOT NULL,
  "email_norm" text NOT NULL,
  "color" text DEFAULT '' NOT NULL,
  "color_name" text DEFAULT '' NOT NULL,
  "amount_cents" integer DEFAULT 0 NOT NULL,
  "currency" text DEFAULT 'USD' NOT NULL,
  "gateway" text DEFAULT 'stripe' NOT NULL,
  "country" text DEFAULT '' NOT NULL,
  "payment_intent_id" text DEFAULT '' NOT NULL,
  "gateway_ref" text DEFAULT '' NOT NULL,
  "status" text DEFAULT 'created' NOT NULL,
  "refunded_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pad_reservation_code_uq" ON "pad_reservations" USING btree ("code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pad_reservation_status_idx" ON "pad_reservations" USING btree ("tenant_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pad_reservation_email_idx" ON "pad_reservations" USING btree ("tenant_id","email_norm");
