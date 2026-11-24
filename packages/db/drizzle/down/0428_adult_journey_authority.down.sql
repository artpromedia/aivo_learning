DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON adult_journey_audit;
DROP POLICY IF EXISTS tenant_isolation ON adult_journey_audit;
DROP INDEX IF EXISTS adult_journey_audit_target_idx;
DROP TABLE IF EXISTS adult_journey_audit;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON household_ownership_cases;
DROP POLICY IF EXISTS tenant_isolation ON household_ownership_cases;
DROP INDEX IF EXISTS household_ownership_owner_idx;
DROP INDEX IF EXISTS household_ownership_one_pending;
DROP TABLE IF EXISTS household_ownership_cases;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON adult_personal_settings;
DROP POLICY IF EXISTS tenant_isolation ON adult_personal_settings;
DROP TABLE IF EXISTS adult_personal_settings;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON family_onboarding_requests;
DROP POLICY IF EXISTS tenant_isolation ON family_onboarding_requests;
DROP INDEX IF EXISTS family_onboarding_user_idx;
DROP TABLE IF EXISTS family_onboarding_requests;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON adult_journey_invitations;
DROP POLICY IF EXISTS tenant_isolation ON adult_journey_invitations;
DROP INDEX IF EXISTS adult_journey_inv_learner_idx;
DROP INDEX IF EXISTS adult_journey_inv_token_idx;
DROP TABLE IF EXISTS adult_journey_invitations;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON adult_journey_memberships;
DROP POLICY IF EXISTS tenant_isolation ON adult_journey_memberships;
DROP INDEX IF EXISTS adult_journey_member_user_idx;
DROP INDEX IF EXISTS adult_journey_member_one_active;
DROP TABLE IF EXISTS adult_journey_memberships;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON adult_guardian_contact_requests;
DROP POLICY IF EXISTS tenant_isolation ON adult_guardian_contact_requests;
DROP INDEX IF EXISTS adult_guardian_req_learner_idx;
DROP INDEX IF EXISTS adult_guardian_req_token_idx;
DROP TABLE IF EXISTS adult_guardian_contact_requests;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON district_guardian_roster_contacts;
DROP POLICY IF EXISTS tenant_isolation ON district_guardian_roster_contacts;
DROP INDEX IF EXISTS district_guardian_roster_lookup_idx;
DROP TABLE IF EXISTS district_guardian_roster_contacts;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON verified_parent_memberships;
DROP POLICY IF EXISTS tenant_isolation ON verified_parent_memberships;
DROP INDEX IF EXISTS verified_parent_user_idx;
DROP INDEX IF EXISTS verified_parent_one_active;
DROP TABLE IF EXISTS verified_parent_memberships;
