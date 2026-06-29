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
  // Sponsor-org admins (§12.3): same scope a DISTRICT_ADMIN holds over its
  // tenant, but for a nonprofit / foundation sponsor tenant.
  NONPROFIT_ADMIN = "NONPROFIT_ADMIN",
  FOUNDATION_ADMIN = "FOUNDATION_ADMIN",
  SALES = "SALES",
  MARKETING = "MARKETING",
  CUSTOMER_CARE = "CUSTOMER_CARE",
  SUPPORT = "SUPPORT",
  FINANCE = "FINANCE",
  DEVOPS = "DEVOPS",
  ENGINEERING = "ENGINEERING",
}

export const allRoles = Object.values(Role) as Role[];

export function isRole(value: string | null | undefined): value is Role {
  return typeof value === "string" && allRoles.includes(value as Role);
}
