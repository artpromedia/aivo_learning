-- ============================================================================
-- DOWN migration for apps/web journal 0073_consent_decision_authority
-- Reverses: apps/web/src/server/db/migrations/0073_consent_decision_authority.sql
-- Hand-written and reviewed. Apply via: node packages/db/scripts/run-journal-down.mjs \
--   --journal-dir apps/web/src/server/db/migrations --steps N
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
--   * a decision 0073 (or the service since) marked 'superseded' becomes
--     'revoked': the pre-0073 vocabulary is active | revoked, and the row stays
--     NOT active either way. It is never re-activated — doing so would bring
--     back the duplicate active rows that let a withdrawal miss a consent;
--   * the scope union written onto the kept decision stays (it IS the learner's
--     effective scope);
--   * decision_authority, policy_version and superseded_by are dropped, on the
--     consents rows and on the ledger events. The ledger rows themselves
--     ('superseded' events included) are kept.
-- ============================================================================

DROP INDEX IF EXISTS "consent_one_active_per_authority_uq";

UPDATE "consents" SET "status" = 'revoked' WHERE "status" = 'superseded';

ALTER TABLE "consent_events" DROP COLUMN IF EXISTS "consent_id";

ALTER TABLE "consent_events" DROP COLUMN IF EXISTS "policy_version";

ALTER TABLE "consent_events" DROP COLUMN IF EXISTS "decision_authority";

ALTER TABLE "consents" DROP COLUMN IF EXISTS "superseded_by";

ALTER TABLE "consents" DROP COLUMN IF EXISTS "policy_version";

ALTER TABLE "consents" DROP COLUMN IF EXISTS "decision_authority";
