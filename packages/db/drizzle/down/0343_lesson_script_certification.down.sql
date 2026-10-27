-- Down for 0343 (BX03 lesson-script certification lifecycle). Destructive:
-- drops the promotion record columns; certified rows lose their scorecard
-- binding and must be re-promoted after a re-up.
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "scorecard_sha256";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "scorecard_image_digest";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "certified_at";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "certified_by";
