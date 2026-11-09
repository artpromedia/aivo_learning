CREATE TABLE "payment_intents" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"actor_id" text DEFAULT '' NOT NULL,
	"country" text DEFAULT 'us' NOT NULL,
	"gateway" text NOT NULL,
	"plan" text DEFAULT 'family' NOT NULL,
	"amount_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"status" text DEFAULT 'created' NOT NULL,
	"gateway_ref" text DEFAULT '' NOT NULL,
	"idempotency_key" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"intent_id" text NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "payment_intent_idx" ON "payment_intents" USING btree ("tenant_id","status");
--> statement-breakpoint
CREATE INDEX "payment_attempt_idx" ON "payment_attempts" USING btree ("tenant_id","intent_id");
