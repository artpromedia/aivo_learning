-- Staging #1251 (F3): let identity-svc classify private family offers and
-- guardian contact requests without seeing their rows.
--
-- identity-svc's invite preview answers 404 + code NOT_IDENTITY_INVITE when a
-- non-identity store holds the token, and 404 with no code when no store does
-- (services/identity-svc/src/routes/auth.ts, collaborationTokenExists). The
-- two adult-journey token stores below were never part of that check, so the
-- web invite gate could not tell a private family offer from a garbage token
-- and sent both to sign-in. Both tables are tenant-isolated (0430, ENABLE ROW
-- LEVEL SECURITY): any role that does not own them sees zero rows without an
-- app.tenant_id context, and identity-svc has no tenant for a bearer-less
-- preview.
--
-- invitation_offer_token_exists answers existence only. It returns one
-- boolean and no row data, tenant, status, learner or recipient. It runs as
-- the function owner (the migration role, which owns both tables), so it
-- answers the same whether identity-svc connects as that owner, as is the case
-- today, or as the non-bypassing app_runtime role after the RLS cutover
-- described in 0106.
--
-- Consumed and rotated links. Accepting, declining, withdrawing and expiring
-- an offer keep token_hash (NOT NULL in both tables), so a recipient who
-- reopens a link after acting on it still classifies and reaches the surface
-- that shows the outcome. This mirrors what access_invitations needs
-- consumed_token_hash for (0301). Only a resend rotates token_hash; the
-- superseded link then stops classifying and fails closed as "unknown". The
-- recipient holds the newer link, and keeping a hash history for this
-- existence check alone would widen what the function can be asked about.
--
-- Grants. EXECUTE is revoked from PUBLIC. The owner keeps it implicitly. The
-- only other role granted is app_runtime, the repo's non-bypassing service
-- role (0106), so identity-svc keeps classifying offers when it moves to that
-- role; without the grant that cutover would turn every preview into a
-- permission error.
CREATE OR REPLACE FUNCTION public.invitation_offer_token_exists(p_token_hash text) RETURNS boolean
LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS (SELECT 1 FROM public.adult_journey_invitations WHERE token_hash = p_token_hash)
     OR EXISTS (SELECT 1 FROM public.adult_guardian_contact_requests WHERE token_hash = p_token_hash)
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.invitation_offer_token_exists(text) FROM PUBLIC;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_runtime') THEN
    GRANT EXECUTE ON FUNCTION public.invitation_offer_token_exists(text) TO app_runtime;
  END IF;
END
$$;
