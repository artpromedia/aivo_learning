-- ============================================================================
-- DOWN migration for journaled migration 0390_content_reviewer_contact
-- Reverses: drizzle/0390_content_reviewer_contact.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- drops content_reviewers.contact_email. The (reviewer_id, contact_email)
-- pairs are exported first (destructive-exports.json). Pre-0390 code never
-- reads the column; reviewer notifications simply stop for reviewers whose
-- reviewer_id is not itself an email address.
-- ============================================================================

ALTER TABLE "content_reviewers" DROP COLUMN IF EXISTS "contact_email";
