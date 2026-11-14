-- ============================================================================
-- DOWN migration for journaled migration 0400_k_facilitator_observations
-- Reverses: drizzle/0400_k_facilitator_observations.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Restores the 0396 graph / source CHECKs, drops the grade_band CHECK, the
-- per-band index and the grade_band column. The 0396 constraints only admit
-- `k12w5-prek-%` graphs and the three PreK sources, so the kindergarten rows
-- must go first — they are exported beforehand (destructive-exports.json).
-- -- IRREVERSIBLE: the kindergarten facilitator observation rows (grade_band
-- 'K' and/or source 'facilitator_observation') are deleted and the grade_band
-- column is dropped. Restore path: the rollback export under
-- .rollback-exports/<timestamp>/ holds every deleted row and every row's
-- grade_band; re-apply 0400 and re-insert them.
-- ============================================================================

DROP INDEX IF EXISTS "idx_prek_observation_evidence_learner_band_subject";

DELETE FROM "prek_observation_evidence"
  WHERE "grade_band" <> 'PRE_K' OR "source" = 'facilitator_observation';

ALTER TABLE "prek_observation_evidence" DROP CONSTRAINT IF EXISTS "chk_prek_observation_grade_band";

ALTER TABLE "prek_observation_evidence" DROP CONSTRAINT IF EXISTS "chk_prek_observation_source";
ALTER TABLE "prek_observation_evidence" ADD CONSTRAINT "chk_prek_observation_source" CHECK (
  "source" IN ('adult_observation', 'first_lesson_probe', 'play_discovery')
);

ALTER TABLE "prek_observation_evidence" DROP CONSTRAINT IF EXISTS "chk_prek_observation_graph";
ALTER TABLE "prek_observation_evidence" ADD CONSTRAINT "chk_prek_observation_graph" CHECK ("graph_id" LIKE 'k12w5-prek-%');

ALTER TABLE "prek_observation_evidence" DROP COLUMN IF EXISTS "grade_band";
