-- ============================================================================
-- DOWN migration for journaled migration 0249_model_scorecards_data_origin
-- Reverses: drizzle/0249_model_scorecards_data_origin.sql
-- Hand-written and reviewed (CC-10). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope:
--   * drops the two indexes, the four 0249 CHECK constraints, the shared pin
--     predicate functions and every 0249 column — the table returns to the
--     0176 shape;
--   * IRREVERSIBLE: the forward migration ran a data UPDATE
--     (verification_state := 'unverified_legacy' on legacy rows) — trivially
--     reversed by dropping the column; but rows written by the promotion
--     authority AFTER the forward migration lose their pins (data_origin,
--     scorecard_id/digest, manifest/suite/receipt/code/runtime pins,
--     verified_at/by) when the columns are dropped. Export those rows
--     (SELECT * FROM model_scorecards WHERE verification_state = 'verified')
--     BEFORE running this file; restore path = re-register the bindings with
--     their scorecard documents through the authority.
-- ============================================================================

DROP INDEX IF EXISTS "idx_model_scorecards_verification";

DROP INDEX IF EXISTS "model_scorecards_scorecard_id_stage_uq";

ALTER TABLE "model_scorecards" DROP CONSTRAINT IF EXISTS "model_scorecards_traffic_verified_real_ck";

ALTER TABLE "model_scorecards" DROP CONSTRAINT IF EXISTS "model_scorecards_verified_pins_ck";

ALTER TABLE "model_scorecards" DROP CONSTRAINT IF EXISTS "model_scorecards_data_origin_ck";

ALTER TABLE "model_scorecards" DROP CONSTRAINT IF EXISTS "model_scorecards_verification_state_ck";

DROP FUNCTION IF EXISTS model_scorecard_pins_complete(text, text, text, text, jsonb, text, text, text, text, text, timestamp, text);

DROP FUNCTION IF EXISTS model_scorecard_manifest_digests_valid(jsonb);

-- IRREVERSIBLE: forward migration ran a data UPDATE on "model_scorecards" (verification_state backfill); the column is dropped below, so no pre-update values need restoring
-- (verified rows' pins are lost — see header for the export/restore path)

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "verified_by";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "verified_at";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "verification_state";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "runtime_image_digest";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "code_sha";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "receipt_digest";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "eval_suite_digest";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "eval_suite_version";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "dataset_manifest_digests";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "scorecard_digest";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "scorecard_id";

ALTER TABLE "model_scorecards" DROP COLUMN IF EXISTS "data_origin";
