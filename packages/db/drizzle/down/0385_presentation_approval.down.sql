-- ============================================================================
-- DOWN migration for journaled migration 0385_presentation_approval
-- Reverses: drizzle/0385_presentation_approval.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Non-destructive to core rows: drops only the nullable presentation-approval
-- columns; review_status and every placement field keep working.
-- ============================================================================

ALTER TABLE "learner_adaptive_profiles"
  DROP COLUMN IF EXISTS "presentation_approved_by",
  DROP COLUMN IF EXISTS "presentation_approved_at",
  DROP COLUMN IF EXISTS "presentation_approval_note";
