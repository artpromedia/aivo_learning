/**
 * Single source of truth for school-staff roles a district admin can provision
 * via POST /api/district/staff/invite (services/identity-svc/src/routes/district.ts).
 */
export const DISTRICT_PROVISIONABLE_ROLES = [
  "TEACHER",
  "THERAPIST",
  "CAREGIVER",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
  "COUNSELOR",
  "PARAPROFESSIONAL",
  "CASE_MANAGER",
  "INTERVENER",
  "SCHOOL_NURSE",
] as const;

export type DistrictProvisionableRole = (typeof DISTRICT_PROVISIONABLE_ROLES)[number];
