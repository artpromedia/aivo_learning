-- ============================================================================
-- 0521 the D20 identity and guardian tables get the privacy-erasure fence.
--
-- Every table keyed by a learner or user carries `aivo_privacy_erasure_fence`
-- (0353): while a subject is under erasure, a write for them is refused
-- unless the privacy job erasing them holds its lease. 0516 and 0518 created
-- three such tables without it:
--   - user_external_identities   (user_id)
--   - roster_guardian_contacts   (learner_id)
--   - integration_family_notices (learner_id)
-- so a roster sync or a provider sign-in could write for a learner or user
-- whose erasure is in progress. No data is changed and no row is rewritten.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "user_external_identities";
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence"
  BEFORE INSERT OR UPDATE ON "user_external_identities"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "roster_guardian_contacts";
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence"
  BEFORE INSERT OR UPDATE ON "roster_guardian_contacts"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "integration_family_notices";
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence"
  BEFORE INSERT OR UPDATE ON "integration_family_notices"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
