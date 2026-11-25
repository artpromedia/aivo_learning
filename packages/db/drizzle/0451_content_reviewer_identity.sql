-- Content review identity (owner request, 2026-11-25). Owner: learning-svc.
--
-- A recorded review now names the AUTHENTICATED person who made it, and
-- only that person:
--
-- 1. content_reviewers.user_id binds a registry entry to one user account.
--    One account holds at most one registry entry, and an entry may not be
--    bound to the platform admin who registered it (nobody registers
--    themselves). Existing entries keep user_id NULL: they cannot record a
--    review or take a lease until an admin re-registers them with the
--    reviewer's own account. NOT VALID: no existing row is rewritten.
-- 2. learning_content_reviews.reviewer_user_id is the account that recorded
--    the review, which must also be recorded_by_user_id (a review is no
--    longer entered on someone's behalf). NOT VALID: rows recorded before
--    this migration keep reviewer_user_id NULL and are never treated as
--    verified; learning-svc's serving gate does not count their approvals
--    (services/content-review/status.ts). Nothing here backfills or invents
--    a reviewer, a decision or a date.
-- 3. One approval per person per digest: the same account cannot approve the
--    same exact content twice, under any qualification, so one person can
--    never supply two required approvals.
-- 4. A trigger refuses any review row whose (reviewer_id, reviewer_user_id)
--    is not a registered, active registry entry holding the qualification the
--    row claims.
-- Reversible: down/0451_content_reviewer_identity.down.sql.
ALTER TABLE "content_reviewers" ADD COLUMN IF NOT EXISTS "user_id" uuid;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "content_reviewers_user_uq" ON "content_reviewers" ("user_id") WHERE "user_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "content_reviewers" DROP CONSTRAINT IF EXISTS "content_reviewers_not_self_registered";
--> statement-breakpoint
ALTER TABLE "content_reviewers" ADD CONSTRAINT "content_reviewers_not_self_registered" CHECK ("user_id" IS NULL OR "user_id" <> "registered_by_user_id") NOT VALID;
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" ADD COLUMN IF NOT EXISTS "reviewer_user_id" uuid;
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_reviewer_is_recorder";
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_reviewer_is_recorder" CHECK ("reviewer_user_id" IS NOT NULL AND "reviewer_user_id" = "recorded_by_user_id") NOT VALID;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learning_content_reviews_one_approval_uq" ON "learning_content_reviews" ("content_kind","content_key","content_version","content_digest","reviewer_user_id") WHERE "decision" = 'approved' AND "reviewer_user_id" IS NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "learning_content_review_registered_reviewer"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "content_reviewers" r
    WHERE r."reviewer_id" = NEW."reviewer_id"
      AND r."user_id" = NEW."reviewer_user_id"
      AND r."active"
      AND r."qualifications" ? NEW."reviewer_qualification"
  ) THEN
    RAISE EXCEPTION 'content review must name a registered, active reviewer holding the qualification it claims'
      USING ERRCODE = '23514', CONSTRAINT = 'learning_content_reviews_registered_reviewer';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learning_content_reviews_registered_reviewer" ON "learning_content_reviews";
--> statement-breakpoint
CREATE TRIGGER "learning_content_reviews_registered_reviewer" BEFORE INSERT OR UPDATE OF "reviewer_id", "reviewer_user_id", "reviewer_qualification" ON "learning_content_reviews" FOR EACH ROW EXECUTE FUNCTION "learning_content_review_registered_reviewer"();
