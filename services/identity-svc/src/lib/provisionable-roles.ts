/**
 * Single source of truth for school-staff roles a district admin can provision
 * via POST /api/district/staff/invite (services/identity-svc/src/routes/district.ts),
 * and for the roles paused on every provisioning path: the district invite, the
 * school invite (POST /api/school/teachers) and invitation acceptance
 * (POST /api/auth/accept-invite).
 *
 * D15 Choice 7b (B1.7b): INTERVENER and SCHOOL_NURSE are paused from new
 * provisioning until their dedicated screens exist; existing users and sessions
 * remain untouched.
 */
export const PAUSED_PROVISIONABLE_ROLES = [
  "INTERVENER",
  "SCHOOL_NURSE",
] as const;

/** True for a role that no invite or acceptance may provision while Choice 7b holds. */
export function isPausedProvisionableRole(role: string): boolean {
  return (PAUSED_PROVISIONABLE_ROLES as readonly string[]).includes(role.trim().toUpperCase());
}

export const DISTRICT_PROVISIONABLE_ROLES = [
  "TEACHER",
  "THERAPIST",
  "CAREGIVER",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
  "COUNSELOR",
  "PARAPROFESSIONAL",
  "CASE_MANAGER",
] as const;

export type DistrictProvisionableRole = (typeof DISTRICT_PROVISIONABLE_ROLES)[number];
