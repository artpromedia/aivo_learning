-- WS9 serve-path verdict cache: reuse a verdict only for what it was decided
-- against, and stop an uncertain reviewer from refusing content forever.
--
-- Staging 1262: the cache key was (tenant_id, lesson_digest) with no expiry,
-- so one rejection held for every later serve of that content, including a
-- rejection whose only reasons were reviewer passes below the confidence
-- threshold, and including after the rubric, reviewer or instructions changed.
--
-- review_basis  sha256 of rubric version, reviewer model, revision and prompt
--               version, objective, grade, delivery level, age band, locale,
--               accommodation tokens and confidence threshold. A row is reused
--               only when it matches; rows from before this migration are NULL
--               and are reviewed again on their next serve.
-- expires_at    set only on a low-confidence-only rejection. NULL = no expiry
--               (every pass, and every explicit rejection).
ALTER TABLE "redteam_review_verdicts" ADD COLUMN IF NOT EXISTS "review_basis" varchar(64);
--> statement-breakpoint
ALTER TABLE "redteam_review_verdicts" ADD COLUMN IF NOT EXISTS "expires_at" timestamptz;
