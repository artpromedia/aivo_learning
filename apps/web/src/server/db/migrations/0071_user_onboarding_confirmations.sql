CREATE TABLE IF NOT EXISTS "user_onboarding_confirmations" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "user_id" text NOT NULL,
  "kind" text NOT NULL,
  "document_version" text NOT NULL,
  "accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "user_onboarding_confirmations_kind_check" CHECK ("kind" IN ('terms', 'guardian_attestation'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_onboarding_confirmations_user_kind_version_uq" ON "user_onboarding_confirmations" USING btree ("tenant_id","user_id","kind","document_version");
