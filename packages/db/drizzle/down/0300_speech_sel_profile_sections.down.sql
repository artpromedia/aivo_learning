-- ============================================================================
-- DOWN migration for journaled migration 0300_speech_sel_profile_sections
-- Reverses: drizzle/0300_speech_sel_profile_sections.sql
-- Hand-written (Speech/SEL producer); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: two nullable columns and their two object-shape CHECK
-- constraints. Dropping the columns loses the governed Speech / SEL sections
-- written while 0300 was live (the composed CommunicationProfile / SelProfile
-- on each revision); the revisions themselves, their placements, the 1.0
-- adult-reported synthesis (synthesis_profile) and every 0296 measurement
-- column are untouched. The migrate-down runner exports those values to JSONL
-- first (destructive-exports.json), so the rollback is lossless by default.
-- Without the columns the family / care-team projectors read no governed
-- Speech / SEL section again (communicationProfile / selProfile fall back to
-- their pre-0300 behaviour — the measured Speech section is absent and the
-- family SEL section comes from the adult synthesis only, exactly pre-0300).
ALTER TABLE "learner_adaptive_profiles" DROP CONSTRAINT IF EXISTS "learner_adaptive_profiles_sel_profile_ck";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP CONSTRAINT IF EXISTS "learner_adaptive_profiles_speech_profile_ck";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "sel_profile";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "speech_profile";
