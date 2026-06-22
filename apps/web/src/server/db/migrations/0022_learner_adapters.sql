CREATE TABLE "learner_adapters" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"adapter_id" text DEFAULT '' NOT NULL,
	"base_model" text DEFAULT '' NOT NULL,
	"job_ref" text DEFAULT '' NOT NULL,
	"dataset_size" integer DEFAULT 0 NOT NULL,
	"error" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "learner_adapter_idx" ON "learner_adapters" USING btree ("tenant_id","learner_id");
