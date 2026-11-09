-- BX03 (launch red-team): generated-lesson pre-generation lifecycle. Owner:
-- learning-svc. Additive.
--
-- `generated_lesson_scripts.status` gains two values beside 'active'/'retired'
-- (free text, no enum — same as 0149): 'candidate' is the pre-generation
-- job's output and is NEVER selected by prepare; 'certified' is set only by
-- `pnpm lessons:promote` from a SEALED lesson scorecard the existing verifier
-- (scripts/ci/verify-lesson-scorecard.mjs) accepted. The promotion record
-- lives on the row so serving can bind to the image the scorecard sealed:
--   scorecard_sha256       — the accepted scorecard's self-hash;
--   scorecard_image_digest — the image digest it was sealed for (prepare
--                            serves the row only while this matches
--                            LESSON_IMAGE_DIGEST);
--   certified_at / certified_by — when and who ran the promotion.
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "scorecard_sha256" varchar(64);
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "scorecard_image_digest" varchar(80);
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "certified_at" timestamp;
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "certified_by" text;
