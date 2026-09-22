-- C07 — typed campaign job kinds, runner progress and the exported candidate.
--
-- The campaign STATE MACHINE (0214: draft → … → completed → evaluating →
-- qualified / rejected → …) is unchanged and stays the closed map both
-- twin literals pin. Three nullable columns on training_campaigns carry what
-- the runner protocol needed and could not record:
--
--   job_kind   which execution job a runner dispatches to:
--              'track-b-pretrain' (the canonical Track-B pipeline,
--              aivo_ml.campaign — every existing row) or 'qlora-adaptation'
--              (the governed QLoRA adaptation job, aivo_ml.adaptation_campaign).
--              CHECKed to that closed vocabulary; existing rows are backfilled
--              and the default keeps a pre-0290 writer on the Track-B path.
--   progress   the runner's last validated `aivo.campaign-progress/1` document
--              (heartbeat / suspend / complete / fail): the finer phase
--              (admitted, materializing, running, interrupted,
--              training-completed, upload-pending, evaluating,
--              evaluation-failed, candidate-ready), step counters, the last
--              VERIFIED remote checkpoint + sidecar manifest (the resume
--              identity), uploaded artifacts, receipt digests, a sanitized
--              failure and spend figures. Attempt, lease holder and the
--              heartbeat instant are written by the control plane, never
--              taken from the runner.
--   candidate  the exported `aivo.candidate-bundle/1` a qlora-adaptation
--              completion proved: bundle / adapter / base / tokenizer digests,
--              recipe, materialization and campaign-request pins, image and
--              source identity, remote object keys, the evaluation outcome
--              (failed categories stay visible), receipt digests, the remote
--              verification instant and the derived `eligible` flag.
--              `completed` + `candidate-ready` is a run that finished with an
--              eligible candidate; it is NOT qualification (evaluating →
--              qualified / rejected remain human decisions).
--
-- (status, job_kind) is what a runner's typed claim (`jobKinds`) and the
-- operator status surface filter on.
ALTER TABLE "training_campaigns" ADD COLUMN IF NOT EXISTS "job_kind" text;--> statement-breakpoint
ALTER TABLE "training_campaigns" ADD COLUMN IF NOT EXISTS "progress" jsonb;--> statement-breakpoint
ALTER TABLE "training_campaigns" ADD COLUMN IF NOT EXISTS "candidate" jsonb;--> statement-breakpoint
UPDATE "training_campaigns" SET "job_kind" = 'track-b-pretrain' WHERE "job_kind" IS NULL;--> statement-breakpoint
ALTER TABLE "training_campaigns" ALTER COLUMN "job_kind" SET DEFAULT 'track-b-pretrain';--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'training_campaigns_job_kind_ck'
  ) THEN
    ALTER TABLE "training_campaigns" ADD CONSTRAINT "training_campaigns_job_kind_ck"
      CHECK ("job_kind" IS NULL OR "job_kind" IN ('track-b-pretrain', 'qlora-adaptation'));
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_campaigns_status_job_kind_idx"
  ON "training_campaigns" ("status", "job_kind");
