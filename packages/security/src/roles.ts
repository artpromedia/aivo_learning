export enum Role {
  PARENT = "PARENT",
  LEARNER = "LEARNER",
  TEACHER = "TEACHER",
  CAREGIVER = "CAREGIVER",
  THERAPIST = "THERAPIST",
  PLATFORM_ADMIN = "PLATFORM_ADMIN",
  DISTRICT_ADMIN = "DISTRICT_ADMIN",
  SCHOOL_ADMIN = "SCHOOL_ADMIN",
  SPED_LEAD = "SPED_LEAD",
  // Caseload-scoped school support roles (Prompt J2)
  COUNSELOR = "COUNSELOR",
  PARAPROFESSIONAL = "PARAPROFESSIONAL",
  CASE_MANAGER = "CASE_MANAGER",
  // Sponsor-org admins (§12.3): same scope a DISTRICT_ADMIN holds over its
  // tenant, but for a nonprofit / foundation sponsor tenant.
  NONPROFIT_ADMIN = "NONPROFIT_ADMIN",
  FOUNDATION_ADMIN = "FOUNDATION_ADMIN",
  // Sponsor community facilitator (CMP10): least-privilege cohort-scoped role
  // managed by NONPROFIT_ADMIN / FOUNDATION_ADMIN. Sees cohort summaries and
  // logs audited non-clinical session check-ins; never accesses billing, IEP
  // legal records, COPPA consent, or account erasure.
  COMMUNITY_FACILITATOR = "COMMUNITY_FACILITATOR",
  SALES = "SALES",
  MARKETING = "MARKETING",
  CUSTOMER_CARE = "CUSTOMER_CARE",
  SUPPORT = "SUPPORT",
  FINANCE = "FINANCE",
  DEVOPS = "DEVOPS",
  ENGINEERING = "ENGINEERING",
  // Security & Trust operators (admin enterprise design 03). Until this member
  // existed, Security operators had to sign in as PLATFORM_ADMIN — the
  // wildcard — to do a job whose grant is security ops, audit, compliance and
  // impersonation. A dedicated role is a privilege REDUCTION for them.
  SECURITY = "SECURITY",
  // Special-needs school staff (owner decision 2026-12-06; DB enum 0497).
  // Least privilege: neither role bundles a permission (rolePermissions), so
  // holding it opens no learner record. A service grants access by role and by
  // assignment: family-svc's role-task feed serves only the kinds
  // @aivo/role-tasks lists for the role, and a nurse receives an adult alert
  // only as a named DB-07 recipient. Neither is a platform or enterprise admin.
  /** A deafblind learner's one-to-one intervener. */
  INTERVENER = "INTERVENER",
  /** A school nurse, who receives health-check requests. */
  SCHOOL_NURSE = "SCHOOL_NURSE",
}

export const allRoles = Object.values(Role) as Role[];

export function isRole(value: string | null | undefined): value is Role {
  return typeof value === "string" && allRoles.includes(value as Role);
}
