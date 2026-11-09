CREATE TABLE "consent_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"guardian_id" text DEFAULT '' NOT NULL,
	"event" text NOT NULL,
	"method" text DEFAULT '' NOT NULL,
	"scope" text DEFAULT '' NOT NULL,
	"actor_id" text DEFAULT '' NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "consent_event_idx" ON "consent_events" USING btree ("tenant_id","learner_id");
