-- ============================================================================
-- DOWN migration for journaled migration 0502_safety_record_subjects_fence
-- Reverses: drizzle/0502_safety_record_subjects_fence.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Removes the privacy-erasure fence from safety_record_subjects. No data is
-- changed.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "safety_record_subjects";
