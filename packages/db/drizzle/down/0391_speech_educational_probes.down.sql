-- ============================================================================
-- DOWN migration for journaled migration 0391_speech_educational_probes
-- Reverses: drizzle/0391_speech_educational_probes.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Destructive to the additive layer only: drops the specialist-review rows
-- and the educational probe rows (both exported to JSONL first by
-- src/migrate-down.ts — see destructive-exports.json). therapist_assessments,
-- baseline_requirements and every other Speech source are untouched.
-- ============================================================================

DROP INDEX IF EXISTS "uq_speech_probe_reviews_probe";
DROP TABLE IF EXISTS "speech_probe_reviews";

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "speech_educational_probes";
DROP INDEX IF EXISTS "idx_speech_probes_tenant_review";
DROP INDEX IF EXISTS "idx_speech_probes_learner_created";
DROP INDEX IF EXISTS "uq_speech_probes_idem";
DROP TABLE IF EXISTS "speech_educational_probes";
