-- C1: a homework session's completion is counted from the work and review
-- events the service recorded, not from the counts the client posts.
--
--   homework_sessions.completion_evidence
--       the summary written once, in the completion transaction: the
--       client's self-reported counts (kept as a self-report), the verified
--       attempts, revisions, supported and independent demonstrations the
--       service counted from its own records, and the XP that completion
--       earned. A replayed completion answers from this column, so it returns
--       the same XP whatever the replay posts.
--
-- Additive and nullable. Nothing is backfilled: a session completed before
-- this column existed keeps NULL, which means "legacy self-report" — its
-- problems_attempted / problems_completed are the client's numbers, they stay
-- as they were written, and the XP it was given is not recomputed.
ALTER TABLE "homework_sessions"
  ADD COLUMN IF NOT EXISTS "completion_evidence" jsonb;
