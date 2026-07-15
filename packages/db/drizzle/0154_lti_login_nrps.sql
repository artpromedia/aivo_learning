-- LTI 1.3 OIDC login + NRPS roster (integration-svc).
-- See packages/db/src/schema/lti_runtime.ts.
--
-- lti_oidc_nonces: single-use secrets minted by the third-party-initiated
-- login endpoint (GET/POST /api/lti/login). One row per nonce (id_token
-- replay guard) or state id (login-leg binding). The launch leg consumes a
-- row exactly once (consumed_at set atomically) and rejects unknown,
-- already-consumed, or expired values; expired rows are pruned
-- opportunistically on issue.
--
-- lti_context_memberships: the NRPS roster — users AIVO has seen launch into
-- an LTI context, upserted per launch on the platform `sub`, served via
-- GET /api/lti/nrps/contexts/:contextId/memberships.

CREATE TABLE IF NOT EXISTS "lti_oidc_nonces" (
  "id"          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "kind"        text NOT NULL,
  "value"       text NOT NULL,
  "issuer"      text NOT NULL,
  "client_id"   text,
  "expires_at"  timestamptz NOT NULL,
  "consumed_at" timestamptz,
  "created_at"  timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "lti_oidc_nonces_kind_value_idx" ON "lti_oidc_nonces" ("kind", "value");

CREATE INDEX IF NOT EXISTS "lti_oidc_nonces_expires_idx" ON "lti_oidc_nonces" ("expires_at");

CREATE TABLE IF NOT EXISTS "lti_context_memberships" (
  "id"             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "context_id"     uuid NOT NULL REFERENCES "lti_contexts"("id") ON DELETE CASCADE,
  "lti_user_id"    text NOT NULL,
  "email"          text,
  "name"           text,
  "roles"          jsonb NOT NULL DEFAULT '[]'::jsonb,
  "aivo_role"      text,
  "last_launch_at" timestamptz NOT NULL DEFAULT now(),
  "created_at"     timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "lti_context_memberships_unique_idx" ON "lti_context_memberships" ("context_id", "lti_user_id");

CREATE INDEX IF NOT EXISTS "lti_context_memberships_by_context" ON "lti_context_memberships" ("context_id");
