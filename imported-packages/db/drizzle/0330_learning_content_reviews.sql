-- Complete Learning Experience — qualified human review of instructional
-- content (master prompt §9: "Qualified learning/content reviewers must
-- approve the instructional cues, project rubrics, offline feedback branches
-- and supported content scope … an agent must not sign off").
-- Owner: learning-svc. Not learner data (no learner identity).
--
-- One append-only row per human review of ONE exact content version: the
-- content digest (sha256 over the canonical reviewable content) binds the
-- review to what the reviewer actually saw, like content-pack PackReview —
-- if the content changes, the review no longer matches and the item falls
-- back to draft_pending_review on its own. Effective status is derived
-- (services/learning-svc/src/services/content-review): every required
-- reviewer-qualification group must hold an approval on the current digest
-- and no reviewer's latest decision on it may be changes_requested.
-- Recorded only by an authenticated human operator (never a service token).

CREATE TABLE IF NOT EXISTS "learning_content_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "content_kind" text NOT NULL CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set')),
  "content_key" text NOT NULL,
  "content_version" integer NOT NULL CHECK ("content_version" > 0),
  "content_digest" text NOT NULL CHECK ("content_digest" ~ '^[0-9a-f]{64}$'),
  "reviewer_id" varchar(255) NOT NULL,
  "reviewer_name" varchar(200) NOT NULL,
  "reviewer_qualification" text NOT NULL CHECK ("reviewer_qualification" IN ('certified_teacher','sped_specialist','speech_language_pathologist','family_engagement_specialist','curriculum_specialist')),
  "qualification_detail" varchar(300) NOT NULL,
  "decision" text NOT NULL CHECK ("decision" IN ('approved','changes_requested')),
  "standards_checked" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "notes" varchar(2000),
  "reviewed_at" timestamp with time zone NOT NULL,
  "recorded_by_user_id" uuid NOT NULL,
  "client_request_id" text NOT NULL,
  "recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learning_content_reviews_client_uq" ON "learning_content_reviews" ("client_request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learning_content_reviews_item_idx" ON "learning_content_reviews" ("content_kind","content_key","content_version","content_digest");
