-- A database that applied a branch migration under 0471's journal timestamp
-- (staging: 0471_invitation_offer_token_exists) records 1795564800034 as its
-- head, so Drizzle treats main's 0471 as applied and never adds its columns.
-- Every served-lesson red-team review then fails reading the verdict cache
-- (42703 column "review_basis" does not exist) and lesson prepare returns 503.
-- Reassert 0471's nullable columns; existing verdicts keep NULL, which 0471
-- already defines as "review again on next serve".
--
-- Unlike 0418 this does not insert a journal row for 0471: on the diverged
-- database that timestamp is already taken by the branch migration's hash.
ALTER TABLE "redteam_review_verdicts" ADD COLUMN IF NOT EXISTS "review_basis" varchar(64);
--> statement-breakpoint
ALTER TABLE "redteam_review_verdicts" ADD COLUMN IF NOT EXISTS "expires_at" timestamptz;
--> statement-breakpoint
DO $$
BEGIN
  IF (
    SELECT count(*) FROM pg_attribute
    WHERE attrelid = 'redteam_review_verdicts'::regclass
      AND NOT attisdropped AND NOT attnotnull
      AND (
        (attname = 'review_basis' AND format_type(atttypid, atttypmod) = 'character varying(64)')
        OR (attname = 'expires_at' AND format_type(atttypid, atttypmod) = 'timestamp with time zone')
      )
  ) <> 2 THEN
    RAISE EXCEPTION 'Cannot reconcile 0471: verdict basis columns have incompatible definitions';
  END IF;
END $$;
