CREATE TABLE "tutor_addon_entitlements" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"tutor_sku" text NOT NULL,
	"tutor_name" text DEFAULT '' NOT NULL,
	"subscription_id" text DEFAULT '' NOT NULL,
	"tier" text DEFAULT 'standard' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"effective_at" timestamp with time zone DEFAULT now() NOT NULL,
	"grace_period_ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "tutor_addon_entitlement_idx" ON "tutor_addon_entitlements" USING btree ("tenant_id","learner_id","tutor_sku");
