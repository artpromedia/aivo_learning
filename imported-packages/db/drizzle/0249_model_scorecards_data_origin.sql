-- CC-10 — model_scorecards: evaluation data origin, evidence pins and an
-- explicit verification state (closes P1-SCORECARD-TABLE-NO-ORIGIN;
-- complements 0176 / 0201 / 0215 / 0248).
--
-- Until now the 0176 table could not say whether a scorecard was measured on
-- real or synthetic data, nor what it measured: no artifact/receipt/manifest/
-- suite/code/runtime pins. Readers that gate decisions on it (mastery-svc
-- dkt.py verify_scorecard, recommendation-svc monitor-agent.ts
-- agentScorecardPassed) therefore accepted ANY `passed` row.
--
-- After this migration there is exactly ONE promotion authority: the binding-
-- side path in model-serving-svc (routes/deployments.py + scorecard_authority.py).
-- It verifies a pinned scorecard document against the binding's artifact digest
-- and the SIGNED training receipt, and writes the verified record here with
-- verification_state = 'verified' and every pin filled. This table is the
-- verified-scorecard LEDGER of that authority, never a second authority.
--
--   * every pre-existing row is marked verification_state = 'unverified_legacy'
--     (visible, named, never silently treated as verified);
--   * a 'verified' row MUST carry data_origin and every pin
--     (model_scorecards_verified_pins_ck; predicate shared with readers through
--     model_scorecard_pins_complete so it cannot drift);
--   * a TRAFFIC-RELEVANT row (stage canary/production AND passed) MUST be
--     verified on REAL data (model_scorecards_traffic_verified_real_ck). The
--     constraint is added NOT VALID so legacy rows survive — they stay
--     unverified_legacy and every reader refuses them for traffic — and is then
--     VALIDATEd when history allows; a legacy violator leaves it NOT VALID with a
--     NOTICE (it still refuses every new INSERT/UPDATE);
--   * (scorecard_id, stage) is unique so one scorecard id cannot carry two
--     different contents at the same stage (tamper = refused at write time).
-- Additive; hand-written down migration: down/0249_model_scorecards_data_origin.down.sql.

ALTER TABLE "model_scorecards"
  ADD COLUMN IF NOT EXISTS "data_origin" text,
  ADD COLUMN IF NOT EXISTS "scorecard_id" text,
  ADD COLUMN IF NOT EXISTS "scorecard_digest" char(71),
  ADD COLUMN IF NOT EXISTS "dataset_manifest_digests" jsonb,
  ADD COLUMN IF NOT EXISTS "eval_suite_version" text,
  ADD COLUMN IF NOT EXISTS "eval_suite_digest" char(71),
  ADD COLUMN IF NOT EXISTS "receipt_digest" char(71),
  ADD COLUMN IF NOT EXISTS "code_sha" char(40),
  ADD COLUMN IF NOT EXISTS "runtime_image_digest" char(71),
  ADD COLUMN IF NOT EXISTS "verification_state" varchar(20),
  ADD COLUMN IF NOT EXISTS "verified_at" timestamp,
  ADD COLUMN IF NOT EXISTS "verified_by" text;
--> statement-breakpoint
-- Legacy rows: explicitly unverified, never silently grandfathered.
UPDATE "model_scorecards"
   SET "verification_state" = 'unverified_legacy'
 WHERE "verification_state" IS NULL;
--> statement-breakpoint
ALTER TABLE "model_scorecards"
  ALTER COLUMN "verification_state" SET DEFAULT 'unverified_legacy';
--> statement-breakpoint
ALTER TABLE "model_scorecards"
  ALTER COLUMN "verification_state" SET NOT NULL;
--> statement-breakpoint
-- A non-empty array whose every element is a sha256 digest.
CREATE OR REPLACE FUNCTION model_scorecard_manifest_digests_valid(p_digests jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p_digests IS NOT NULL
     AND jsonb_typeof(p_digests) = 'array'
     AND jsonb_array_length(p_digests) >= 1
     AND NOT EXISTS (
           SELECT 1 FROM jsonb_array_elements_text(p_digests) AS e(digest)
            WHERE e.digest !~ '^sha256:[0-9a-f]{64}$'
         )
$$;
--> statement-breakpoint
-- ONE predicate for "this row carries every pin a verified scorecard needs" —
-- used by the CHECK below and available to readers (never restated by hand).
CREATE OR REPLACE FUNCTION model_scorecard_pins_complete(
  p_data_origin text,
  p_scorecard_id text,
  p_scorecard_digest text,
  p_artifact_digest text,
  p_dataset_manifest_digests jsonb,
  p_eval_suite_version text,
  p_eval_suite_digest text,
  p_receipt_digest text,
  p_code_sha text,
  p_runtime_image_digest text,
  p_verified_at timestamp,
  p_verified_by text
) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  -- Every operand is NULL-safe: a CHECK that evaluates to NULL passes in SQL,
  -- so a missing pin must read as FALSE here, never as "unknown".
  SELECT coalesce(p_data_origin, '') IN ('real', 'synthetic', 'mixed')
     AND length(btrim(coalesce(p_scorecard_id, ''))) > 0
     AND coalesce(p_scorecard_digest, '') ~ '^sha256:[0-9a-f]{64}$'
     AND coalesce(p_artifact_digest, '') ~ '^sha256:[0-9a-f]{64}$'
     AND model_scorecard_manifest_digests_valid(p_dataset_manifest_digests)
     AND length(btrim(coalesce(p_eval_suite_version, ''))) > 0
     AND coalesce(p_eval_suite_digest, '') ~ '^sha256:[0-9a-f]{64}$'
     AND coalesce(p_receipt_digest, '') ~ '^sha256:[0-9a-f]{64}$'
     AND coalesce(p_code_sha, '') ~ '^[0-9a-f]{40}$'
     AND coalesce(p_runtime_image_digest, '') ~ '^sha256:[0-9a-f]{64}$'
     AND p_verified_at IS NOT NULL
     AND length(btrim(coalesce(p_verified_by, ''))) > 0
$$;
--> statement-breakpoint
-- Constraints (NOT VALID: enforced for every new INSERT/UPDATE at once;
-- validated below where history allows). Idempotent on re-run.
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT * FROM (VALUES
      ('model_scorecards_verification_state_ck',
       $c$ CHECK ("verification_state" IN ('verified', 'unverified_legacy')) $c$),
      ('model_scorecards_data_origin_ck',
       $c$ CHECK ("data_origin" IS NULL OR "data_origin" IN ('real', 'synthetic', 'mixed')) $c$),
      ('model_scorecards_verified_pins_ck',
       $c$ CHECK ("verification_state" <> 'verified'
                  OR model_scorecard_pins_complete("data_origin", "scorecard_id", "scorecard_digest",
                                                   "artifact_digest", "dataset_manifest_digests",
                                                   "eval_suite_version", "eval_suite_digest",
                                                   "receipt_digest", "code_sha", "runtime_image_digest",
                                                   "verified_at", "verified_by")) $c$),
      ('model_scorecards_traffic_verified_real_ck',
       $c$ CHECK (NOT ("stage" IN ('canary', 'production') AND "passed")
                  OR ("verification_state" = 'verified' AND coalesce("data_origin", '') = 'real')) $c$)
    ) AS t(name, body)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = c.name) THEN
      EXECUTE format('ALTER TABLE "model_scorecards" ADD CONSTRAINT %I %s NOT VALID', c.name, c.body);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
-- Validate what history allows; a legacy traffic row that predates the
-- authority leaves its constraint NOT VALID (still refusing every new write)
-- and is named in a NOTICE — an operator re-registers or retires it.
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'model_scorecards'::regclass
       AND conname LIKE 'model_scorecards_%_ck'
       AND NOT convalidated
     ORDER BY conname
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE "model_scorecards" VALIDATE CONSTRAINT %I', c.conname);
    EXCEPTION WHEN check_violation THEN
      RAISE NOTICE '0249_model_scorecards_data_origin: constraint % stays NOT VALID — a legacy row violates it (unverified_legacy; every reader refuses it for traffic; the constraint still refuses every new write)', c.conname;
    END;
  END LOOP;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "model_scorecards_scorecard_id_stage_uq"
  ON "model_scorecards" ("scorecard_id", "stage")
  WHERE "scorecard_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_model_scorecards_verification"
  ON "model_scorecards" ("verification_state", "stage", "passed");
