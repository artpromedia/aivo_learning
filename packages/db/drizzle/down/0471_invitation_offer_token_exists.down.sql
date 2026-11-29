-- ============================================================================
-- DOWN migration for journaled migration 0471_invitation_offer_token_exists
-- Reverses: drizzle/0471_invitation_offer_token_exists.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- ============================================================================
-- Dropping the function also drops its EXECUTE grants. identity-svc then
-- stops classifying adult-journey offer tokens (they preview as unknown).
DROP FUNCTION IF EXISTS public.invitation_offer_token_exists(text);
