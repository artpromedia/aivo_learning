/**
 * Completeness audit tenant fixture (Stage 0 — release/completeness).
 *
 * Completely isolated from both:
 *   - the shared staging CI roster (scripts/ops/staging-fixture-controller.mts)
 *   - the enterprise release-certification matrix (release-certification-fixture.ts, prefix ce57…)
 *
 * Uses fixed deterministic UUIDs prefixed `ca00` ("Completeness Audit") and
 * synthetic fictional identities only (never real children's data).
 *
 * Covers every required persona:
 *   - One fictional family with two learners at different grade bands (Grade 2
 *     early elementary + Grade 9 secondary), primary parent, second parent,
 *     caregiver, and therapist
 *   - One district with a district admin and one school (tenantId !== schoolId)
 *     with a teacher and a school admin
 *   - One sponsor organization with a sponsor admin (NONPROFIT_ADMIN); the
 *     community facilitator is tracked explicitly as an un-entitled Stage 1
 *     finding rather than inventing an entitlement
 *   - One account for each of the eight workforce staff roles in
 *     packages/security/src/staff-policy-catalog.ts
 */

const id = (suffix: string) => `ca000000-0000-4000-8000-${suffix.padStart(12, "0")}`;

export const AUDIT_TENANTS = {
  family: {
    id: id("a00000000001"),
    name: "CMP Audit Rivera Family",
    type: "B2C_FAMILY",
    licensingTier: "B2C_PARENT_PAY",
    seatLimit: null as number | null,
    authProvider: "dual",
  },
  district: {
    id: id("b00000000001"),
    name: "CMP Audit Cascade Unified District",
    type: "B2B_DISTRICT",
    licensingTier: "B2B_SEAT_LICENSED",
    seatLimit: 500,
    authProvider: "dual",
  },
  sponsor: {
    id: id("c00000000001"),
    name: "CMP Audit Horizon Learning Foundation",
    type: "B2B_NONPROFIT",
    licensingTier: "B2B_SEAT_LICENSED",
    seatLimit: 100,
    authProvider: "dual",
  },
  platform: {
    id: id("f00000000001"),
    name: "CMP Audit Platform Operations",
    type: "B2B_DISTRICT",
    licensingTier: "B2B_SEAT_LICENSED",
    seatLimit: 50,
    authProvider: "legacy",
  },
} as const;

export const AUDIT_SCHOOLS = {
  cascadeElementary: {
    id: id("b00000000011"),
    tenantId: AUDIT_TENANTS.district.id,
    name: "CMP Audit Cascade Elementary",
    city: "Portland",
    state: "OR",
    zip: "97205",
    principalName: "Marcus Chen",
    principalEmail: "cmp-school-admin+clerk_test@example.com",
  },
} as const;

export const AUDIT_CLASSROOMS = {
  grade2Discovery: {
    id: id("b00000000021"),
    tenantId: AUDIT_TENANTS.district.id,
    schoolId: AUDIT_SCHOOLS.cascadeElementary.id,
    name: "Room 204 — Grade 2 Discovery",
    gradeLevel: "2",
    subject: "General",
    capacity: 24,
  },
} as const;

export interface AuditUser {
  id: string;
  email: string;
  name: string;
  role:
    | "PARENT"
    | "LEARNER"
    | "TEACHER"
    | "CAREGIVER"
    | "THERAPIST"
    | "SCHOOL_ADMIN"
    | "DISTRICT_ADMIN"
    | "NONPROFIT_ADMIN"
    | "COMMUNITY_FACILITATOR"
    | "PLATFORM_ADMIN"
    | "SALES"
    | "MARKETING"
    | "SUPPORT"
    | "FINANCE"
    | "DEVOPS"
    | "SECURITY";
  tenantId: string;
  schoolId: string | null;
  /** Whether this adult authenticates through Clerk in V2 launch mode. */
  clerkManaged: boolean;
  /** Workforce staff role_id (from packages/security/src/staff-policy-catalog.ts) if staff. */
  workforceRole?: "sys" | "sales" | "marketing" | "support" | "finance" | "audit" | "ops" | "privacy";
}

export const AUDIT_USERS = {
  // ── Family household (fictional Rivera family) ──────────────────────────
  parent: {
    id: id("100000000001"),
    email: "cmp-parent+clerk_test@example.com",
    name: "Maya Rivera",
    role: "PARENT",
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: null,
    clerkManaged: true,
  },
  secondParent: {
    id: id("100000000002"),
    email: "cmp-second-parent+clerk_test@example.com",
    name: "David Rivera",
    role: "PARENT",
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: null,
    clerkManaged: true,
  },
  caregiver: {
    id: id("100000000003"),
    email: "cmp-caregiver+clerk_test@example.com",
    name: "Elena Morales",
    role: "CAREGIVER",
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: null,
    clerkManaged: true,
  },
  therapist: {
    id: id("100000000004"),
    email: "cmp-therapist+clerk_test@example.com",
    name: "Dr. Jordan Patel",
    role: "THERAPIST",
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: null,
    clerkManaged: true,
  },
  learnerElementaryUser: {
    id: id("100000000011"),
    email: "cmp-learner-k5@example.com",
    name: "Leo Rivera",
    role: "LEARNER",
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: AUDIT_SCHOOLS.cascadeElementary.id,
    clerkManaged: false,
  },
  learnerSecondaryUser: {
    id: id("100000000012"),
    email: "cmp-learner-hs@example.com",
    name: "Nadia Rivera",
    role: "LEARNER",
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: null,
    clerkManaged: false,
  },

  // ── District & School ───────────────────────────────────────────────────
  districtAdmin: {
    id: id("200000000001"),
    email: "cmp-district-admin+clerk_test@example.com",
    name: "Samira Al-Mansoor",
    role: "DISTRICT_ADMIN",
    tenantId: AUDIT_TENANTS.district.id,
    schoolId: null,
    clerkManaged: true,
  },
  schoolAdmin: {
    id: id("200000000002"),
    email: "cmp-school-admin+clerk_test@example.com",
    name: "Marcus Chen",
    role: "SCHOOL_ADMIN",
    tenantId: AUDIT_TENANTS.district.id,
    schoolId: AUDIT_SCHOOLS.cascadeElementary.id,
    clerkManaged: true,
  },
  teacher: {
    id: id("200000000003"),
    email: "cmp-teacher+clerk_test@example.com",
    name: "Hannah Brooks",
    role: "TEACHER",
    tenantId: AUDIT_TENANTS.district.id,
    schoolId: AUDIT_SCHOOLS.cascadeElementary.id,
    clerkManaged: true,
  },

  // ── Sponsor Organization ────────────────────────────────────────────────
  sponsorAdmin: {
    id: id("300000000001"),
    email: "cmp-sponsor-admin+clerk_test@example.com",
    name: "Priya Nair",
    role: "NONPROFIT_ADMIN",
    tenantId: AUDIT_TENANTS.sponsor.id,
    schoolId: null,
    clerkManaged: true,
  },

  // ── Eight Workforce Staff Roles (packages/security/src/staff-policy-catalog.ts) ──
  staffSys: {
    id: id("900000000001"),
    email: "cmp-staff-sys@example.com",
    name: "CMP Staff Sys",
    role: "PLATFORM_ADMIN",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "sys",
  },
  staffSales: {
    id: id("900000000002"),
    email: "cmp-staff-sales@example.com",
    name: "CMP Staff Sales",
    role: "SALES",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "sales",
  },
  staffMarketing: {
    id: id("900000000003"),
    email: "cmp-staff-marketing@example.com",
    name: "CMP Staff Marketing",
    role: "MARKETING",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "marketing",
  },
  staffSupport: {
    id: id("900000000004"),
    email: "cmp-staff-support@example.com",
    name: "CMP Staff Support",
    role: "SUPPORT",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "support",
  },
  staffFinance: {
    id: id("900000000005"),
    email: "cmp-staff-finance@example.com",
    name: "CMP Staff Finance",
    role: "FINANCE",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "finance",
  },
  staffAudit: {
    id: id("900000000006"),
    email: "cmp-staff-audit@example.com",
    name: "CMP Staff Audit",
    role: "SECURITY",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "audit",
  },
  staffOps: {
    id: id("900000000007"),
    email: "cmp-staff-ops@example.com",
    name: "CMP Staff Ops",
    role: "DEVOPS",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "ops",
  },
  staffPrivacy: {
    id: id("900000000008"),
    email: "cmp-staff-privacy@example.com",
    name: "CMP Staff Privacy",
    role: "SECURITY",
    tenantId: AUDIT_TENANTS.platform.id,
    schoolId: null,
    clerkManaged: false,
    workforceRole: "privacy",
  },
} as const satisfies Record<string, AuditUser>;

/**
 * Recorded as a Stage 1 finding rather than inventing an entitlement:
 * user_role enum and sponsor role registry do not yet define a distinct
 * community-facilitator entitlement.
 */
export const AUDIT_UNENTITLED_ROLES = {
  communityFacilitator: {
    plannedEmail: "cmp-facilitator@example.com",
    plannedName: "Tomas Vega",
    tenantId: AUDIT_TENANTS.sponsor.id,
    reason: "No community-facilitator entitlement or user_role enum exists yet (recorded for Stage 1).",
  },
} as const;

export const AUDIT_LEARNERS = {
  elementary: {
    id: id("100000000101"),
    userId: AUDIT_USERS.learnerElementaryUser.id,
    parentId: AUDIT_USERS.parent.id,
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: AUDIT_SCHOOLS.cascadeElementary.id,
    name: "Leo Rivera",
    dateOfBirth: "2018-04-12",
    gradeLevel: "2",
    gradeBand: "K-5",
    schoolingMode: "in_school",
    country: "US",
    region: "OR",
    zipCode: "97205",
  },
  secondary: {
    id: id("100000000102"),
    userId: AUDIT_USERS.learnerSecondaryUser.id,
    parentId: AUDIT_USERS.parent.id,
    tenantId: AUDIT_TENANTS.family.id,
    schoolId: null,
    name: "Nadia Rivera",
    dateOfBirth: "2011-09-18",
    gradeLevel: "9",
    gradeBand: "9-12",
    schoolingMode: "homeschool",
    country: "US",
    region: "OR",
    zipCode: "97205",
  },
} as const;

export const AUDIT_IDS = {
  familySubscription: id("100000000201"),
} as const;

// Invariant: school IDs must never equal tenant IDs.
for (const school of Object.values(AUDIT_SCHOOLS)) {
  if (school.id === school.tenantId) {
    throw new Error(`audit fixture violates tenant!==school: ${school.name}`);
  }
}
