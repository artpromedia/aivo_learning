-- R4 (DV7): an unknown learner country stays NULL. The 'US' default made every
-- insert that omitted country a US learner, so a learner outside the US with
-- no country on file resolved US standards. Existing rows keep their value: a
-- 'US' written by the old default cannot be told apart from a confirmed one,
-- so none is rewritten.
ALTER TABLE "learners" ALTER COLUMN "country" DROP DEFAULT;
