-- Session authentication context (ninth red-team round).
--
-- The sessions row is the STABLE identity of one login session: its `id`
-- becomes the `sid` claim in every access token minted for the session —
-- at login, on every /api/auth/refresh, and on every BFF re-mint — so
-- step-up challenges and grants can bind to the SESSION rather than to
-- the sha256 of one short-lived bearer (which broke on legitimate token
-- refresh). These columns persist the authentication context established
-- at login so refresh and re-mint preserve it instead of silently
-- downgrading (a SAML session's amr previously degraded to a bare access
-- token on its first refresh):
--   provider          — how the session authenticated ("password", "pin",
--                       "saml", "oidc", "clerk").
--   amr               — JSON array of RFC 8176-style method references
--                       established at login (e.g. ["pwd","otp","mfa"]).
--   acr               — assurance level at login ("aal1"/"aal2").
--   authenticated_at  — when the primary authentication completed.
--   mfa_at            — when the second factor was verified (NULL for
--                       single-factor sessions).
--
-- Safe on populated databases: additive nullable columns only (no table
-- rewrite, no backfill — pre-existing sessions simply carry no context
-- and mint context-free tokens exactly as they did before this round).
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "provider" varchar(32);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "amr" text;
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "acr" varchar(16);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "authenticated_at" timestamp;
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "mfa_at" timestamp;
