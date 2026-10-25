-- Launch red-team 2026-10-27, B11 / G-057. Owner: identity-svc. Additive.
--
-- impersonation_sessions.revoked_at — stamped when /api/impersonation/stop or
-- the remote kill switch ends a session. Unlike ended_at (bookkeeping), this
-- column is the revocation signal the shared token-verifier check reads
-- (@aivo/security isImpersonationRevoked): a signed impersonation JWT whose
-- imp_sid row carries revoked_at is refused everywhere, instead of staying
-- valid until imp_exp.
ALTER TABLE "impersonation_sessions" ADD COLUMN IF NOT EXISTS "revoked_at" timestamp;
