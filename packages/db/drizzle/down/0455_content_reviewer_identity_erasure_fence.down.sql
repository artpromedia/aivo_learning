-- Revert only the trigger added to content_reviewers in 0455.
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON public.content_reviewers;
