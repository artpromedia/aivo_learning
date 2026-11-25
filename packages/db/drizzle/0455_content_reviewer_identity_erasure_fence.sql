-- 0451 added user_id to the existing reviewer registry, after 0353 attached
-- its erasure fences. Apply the same subject-write guard to that registry.
CREATE OR REPLACE TRIGGER aivo_privacy_erasure_fence
  BEFORE INSERT OR UPDATE ON public.content_reviewers
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
