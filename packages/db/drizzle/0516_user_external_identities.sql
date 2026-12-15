-- D20 Phase B Proposal 1: verified provider identity bindings & single-use SSO OAuth transactions.
-- Additive migration; no existing columns or rows are altered.

CREATE TABLE IF NOT EXISTS "user_external_identities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" text NOT NULL CHECK ("provider" IN ('clever', 'google', 'classlink')),
  "external_user_id" text NOT NULL,
  "external_district_id" text,
  "verified_at" timestamptz NOT NULL DEFAULT now(),
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_user_external_identities_active"
  ON "user_external_identities" ("tenant_id", "provider", "external_user_id")
  WHERE "revoked_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_user_external_identities_user"
  ON "user_external_identities" ("user_id", "provider");

CREATE TABLE IF NOT EXISTS "sso_oauth_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "provider" text NOT NULL CHECK ("provider" IN ('clever', 'google')),
  "state_hash" varchar(64) NOT NULL UNIQUE,
  "code_verifier" text NOT NULL,
  "redirect_uri" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "consumed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_sso_oauth_transactions_expires"
  ON "sso_oauth_transactions" ("expires_at");
