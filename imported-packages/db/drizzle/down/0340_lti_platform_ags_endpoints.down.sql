-- DOWN migration for journaled migration 0340_lti_platform_ags_endpoints
-- Reverses: drizzle/0340_lti_platform_ags_endpoints.sql
-- LOSSY: the registered extra AGS origins are dropped. Rolled-back code never
-- reads them (it allowed any lineitem_url host).
ALTER TABLE "lti_platforms" DROP COLUMN IF EXISTS "ags_endpoints";
