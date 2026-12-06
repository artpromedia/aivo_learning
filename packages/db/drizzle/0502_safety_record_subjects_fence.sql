-- ============================================================================
-- 0502 safety_record_subjects gets the privacy-erasure fence (CC17).
--
-- Every table keyed by a learner or user carries `aivo_privacy_erasure_fence`
-- (0353): while a subject is under erasure, a write for them is refused
-- unless the privacy job erasing them holds its lease. 0501 left the fence
-- off `safety_record_subjects` because the row is written while the learner
-- is erased. That is not needed:
--   - the family deletion flow (data-governance-svc, identity-svc) sets no
--     fence, so its learner delete still keeps the subject;
--   - a privacy job writes inside its lease, which the fence allows.
-- A learner already fenced by a finished privacy job, whose row is deleted
-- later outside any lease, is refused, as the fence refuses any other write
-- for that subject.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "safety_record_subjects";
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence"
  BEFORE INSERT OR UPDATE ON "safety_record_subjects"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
