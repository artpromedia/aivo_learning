CREATE TABLE "brain_improvements" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"domain" text DEFAULT '' NOT NULL,
	"text" text NOT NULL,
	"change_from" text DEFAULT '' NOT NULL,
	"change_to" text DEFAULT '' NOT NULL,
	"signal" text DEFAULT '' NOT NULL,
	"audience" text DEFAULT 'parent' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"applied_value" text DEFAULT '' NOT NULL,
	"decided_by" text DEFAULT '' NOT NULL,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "brain_improvement_idx" ON "brain_improvements" USING btree ("tenant_id","learner_id");