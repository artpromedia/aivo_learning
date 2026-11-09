CREATE TABLE "model_predictions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text DEFAULT '' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"predicted" real NOT NULL,
	"actual" integer NOT NULL,
	"action" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "model_health" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"sample_n" integer DEFAULT 0 NOT NULL,
	"baseline_error" real DEFAULT 0 NOT NULL,
	"recent_error" real DEFAULT 0 NOT NULL,
	"psi" real DEFAULT 0 NOT NULL,
	"drift_status" text DEFAULT 'stable' NOT NULL,
	"recommendation" text DEFAULT '' NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "model_pred_idx" ON "model_predictions" USING btree ("tenant_id","subject");
--> statement-breakpoint
CREATE INDEX "model_health_idx" ON "model_health" USING btree ("tenant_id","subject");
