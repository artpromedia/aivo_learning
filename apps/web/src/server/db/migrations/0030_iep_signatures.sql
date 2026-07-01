CREATE TABLE "iep_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"signer_id" text NOT NULL,
	"signer_person_id" text DEFAULT '' NOT NULL,
	"typed_name" text NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"ip_hash" text DEFAULT '' NOT NULL,
	"consent_statement" text DEFAULT '' NOT NULL,
	"signed_by_actor_id" text DEFAULT '' NOT NULL,
	"signed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "iep_signature_profile_idx" ON "iep_signatures" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_signature_signer_idx" ON "iep_signatures" USING btree ("signer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_profile_one_active_idx" ON "iep_profiles" USING btree ("tenant_id","learner_id") WHERE "iep_profiles"."status" = 'active';
