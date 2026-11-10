-- ============================================================================
-- Qualified content review: reviewer notification address.
-- Owner: learning-svc (content review queue).
-- ============================================================================
-- content_reviewers.contact_email — where the queue may email a registered
-- reviewer about THEIR work (lease assigned, lease due soon). Optional: when
-- it is null and reviewer_id is itself an email address, that is used; when
-- neither is an address the reviewer is simply not emailed (the queue still
-- shows the lease). Escalations go to the operator inbox configured on
-- learning-svc (CONTENT_REVIEW_ESCALATION_EMAIL), not to a reviewer.
-- Adult staff contact data, never learner data.
-- ============================================================================

ALTER TABLE "content_reviewers" ADD COLUMN IF NOT EXISTS "contact_email" varchar(320);
