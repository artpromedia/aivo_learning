-- WS9 serve-path verdict cache: one signed red-team review verdict per tenant
-- and served-content digest, so a content version is reviewed once, not on
-- every serve. Reviewer-unavailable outcomes are never stored.
CREATE TABLE IF NOT EXISTS "redteam_review_verdicts" (
  "tenant_id" text NOT NULL,
  "lesson_digest" varchar(64) NOT NULL,
  "verdict_id" varchar(160) NOT NULL,
  "outcome" varchar(32) NOT NULL,
  "reviewer_model_id" text NOT NULL,
  "reviewer_model_family" text NOT NULL,
  "generator_model_family" text NOT NULL,
  "verdict" jsonb NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("tenant_id", "lesson_digest"),
  CONSTRAINT "redteam_review_verdicts_outcome_ck" CHECK ("outcome" IN ('passed', 'rejected'))
);
