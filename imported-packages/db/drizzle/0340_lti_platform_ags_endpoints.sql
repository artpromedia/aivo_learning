-- Launch red-team 2026-10-27, B13 / G-017. Owner: integration-svc. Additive.
--
-- lti_platforms.ags_endpoints — extra https origins (beyond the origins of the
-- registration's issuer / token / login / JWKS URLs) that AGS line-item URLs
-- for this platform may live on, e.g. a Canvas institution host
-- (https://district.instructure.com) whose issuer is canvas.instructure.com.
-- POST /api/lti/ags/score refuses (422 lti.lineitem_origin_mismatch) and never
-- mints a client-credentials bearer for a lineitem_url outside that set.
ALTER TABLE "lti_platforms" ADD COLUMN IF NOT EXISTS "ags_endpoints" jsonb DEFAULT '[]'::jsonb NOT NULL;
