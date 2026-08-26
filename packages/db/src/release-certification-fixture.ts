/**
 * Enterprise release-certification identity matrix (Prompt 6, item 3).
 *
 * FIXED ids for every principal the full-stack certification journeys use,
 * so specs, seeds and the evidence report all reference the same rows
 * without parsing seed output. The shape is deliberately production-like:
 *
 *   - tenant ids and school ids are DISTINCT everywhere (the school-scope
 *     canonicalization invariant — no fixture may conflate them);
 *   - multiple tenants (two districts + a nonprofit sponsor org);
 *   - multiple schools, including two campuses in one district;
 *   - a multi-campus administrator (active assignments on both campuses);
 *   - an administrator whose ONLY campus assignment is REVOKED (stale-role
 *     negative journeys);
 *   - a SPED lead;
 *   - a sponsor-org administrator (NONPROFIT_ADMIN — the sponsor role);
 *   - specialized platform roles (support / finance / security /
 *     engineering / customer care) alongside PLATFORM_ADMIN;
 *   - impersonation targets (a teacher and a learner guardian).
 *
 * Seeded by src/seed-release-certification.ts (db:seed:cert). The e2e
 * full-stack launcher imports this module and materializes it to JSON for
 * the Playwright specs, so there is exactly one source of truth.
 */

export const CERT_PASSWORD = "AivoCert!2026";

/** Prefix ce57 — "CERT" — keeps these rows recognizable in any dump. */
const id = (suffix: string) => `ce570000-0000-4000-8000-${suffix.padStart(12, "0")}`;

export const CERT_TENANTS = {
  districtA: { id: id("a00000000001"), name: "CERT Aurora Unified District", type: "B2B_DISTRICT" },
  districtB: { id: id("b00000000001"), name: "CERT Boreal Academy District", type: "B2B_DISTRICT" },
  sponsor: { id: id("c00000000001"), name: "CERT Bright Futures Sponsor", type: "B2B_NONPROFIT" },
  platform: { id: id("f00000000001"), name: "CERT Platform Operations", type: "B2B_DISTRICT" },
} as const;

export const CERT_SCHOOLS = {
  auroraNorth: { id: id("a00000000011"), tenantId: CERT_TENANTS.districtA.id, name: "CERT Aurora North Elementary" },
  auroraSouth: { id: id("a00000000012"), tenantId: CERT_TENANTS.districtA.id, name: "CERT Aurora South Middle" },
  borealMain: { id: id("b00000000011"), tenantId: CERT_TENANTS.districtB.id, name: "CERT Boreal Main Campus" },
} as const;

export interface CertUser {
  id: string;
  email: string;
  name: string;
  role: string;
  tenantId: string;
  /** Primary campus pin (users.school_id); durable assignments may add more. */
  schoolId: string | null;
}

const user = (
  suffix: string,
  email: string,
  name: string,
  role: string,
  tenantId: string,
  schoolId: string | null = null,
): CertUser => ({ id: id(suffix), email, name, role, tenantId, schoolId });

export const CERT_USERS = {
  // ── platform plane ──────────────────────────────────────────────────────
  platformAdmin: user("100000000001", "cert-platform-admin@aivo.dev", "Cert Platform Admin", "PLATFORM_ADMIN", CERT_TENANTS.platform.id),
  support: user("100000000002", "cert-support@aivo.dev", "Cert Support Operator", "SUPPORT", CERT_TENANTS.platform.id),
  finance: user("100000000003", "cert-finance@aivo.dev", "Cert Finance Operator", "FINANCE", CERT_TENANTS.platform.id),
  security: user("100000000004", "cert-security@aivo.dev", "Cert Security Operator", "SECURITY", CERT_TENANTS.platform.id),
  engineering: user("100000000005", "cert-engineering@aivo.dev", "Cert Engineering Reader", "ENGINEERING", CERT_TENANTS.platform.id),
  customerCare: user("100000000006", "cert-care@aivo.dev", "Cert Customer Care", "CUSTOMER_CARE", CERT_TENANTS.platform.id),

  // ── district A (Aurora) ────────────────────────────────────────────────
  districtAdminA: user("200000000001", "cert-district-a@aivo.dev", "Cert Aurora District Admin", "DISTRICT_ADMIN", CERT_TENANTS.districtA.id),
  /** Active on BOTH Aurora campuses (multi-campus assignment). */
  schoolAdminMulti: user("200000000002", "cert-principal-multi@aivo.dev", "Cert Multi-Campus Principal", "SCHOOL_ADMIN", CERT_TENANTS.districtA.id, CERT_SCHOOLS.auroraNorth.id),
  /** Single-campus principal at Aurora North. */
  schoolAdminNorth: user("200000000003", "cert-principal-north@aivo.dev", "Cert North Principal", "SCHOOL_ADMIN", CERT_TENANTS.districtA.id, CERT_SCHOOLS.auroraNorth.id),
  spedLead: user("200000000004", "cert-sped-lead@aivo.dev", "Cert SPED Lead", "SPED_LEAD", CERT_TENANTS.districtA.id, CERT_SCHOOLS.auroraNorth.id),
  /** users.school_id still points at Aurora South, but the durable
   *  assignment row is REVOKED — the stale-role negative journey. */
  revokedAdmin: user("200000000005", "cert-revoked-admin@aivo.dev", "Cert Revoked Admin", "SCHOOL_ADMIN", CERT_TENANTS.districtA.id, CERT_SCHOOLS.auroraSouth.id),
  teacherNorth: user("200000000011", "cert-teacher-north@aivo.dev", "Cert North Teacher", "TEACHER", CERT_TENANTS.districtA.id, CERT_SCHOOLS.auroraNorth.id),
  teacherSouth: user("200000000012", "cert-teacher-south@aivo.dev", "Cert South Teacher", "TEACHER", CERT_TENANTS.districtA.id, CERT_SCHOOLS.auroraSouth.id),
  guardianA: user("200000000021", "cert-guardian-a@aivo.dev", "Cert Aurora Guardian", "PARENT", CERT_TENANTS.districtA.id),

  // ── district B (Boreal) ────────────────────────────────────────────────
  districtAdminB: user("300000000001", "cert-district-b@aivo.dev", "Cert Boreal District Admin", "DISTRICT_ADMIN", CERT_TENANTS.districtB.id),
  schoolAdminBoreal: user("300000000002", "cert-principal-boreal@aivo.dev", "Cert Boreal Principal", "SCHOOL_ADMIN", CERT_TENANTS.districtB.id, CERT_SCHOOLS.borealMain.id),
  teacherBoreal: user("300000000011", "cert-teacher-boreal@aivo.dev", "Cert Boreal Teacher", "TEACHER", CERT_TENANTS.districtB.id, CERT_SCHOOLS.borealMain.id),
  guardianB: user("300000000021", "cert-guardian-b@aivo.dev", "Cert Boreal Guardian", "PARENT", CERT_TENANTS.districtB.id),

  // ── sponsor org ────────────────────────────────────────────────────────
  sponsorAdmin: user("400000000001", "cert-sponsor-admin@aivo.dev", "Cert Sponsor Admin", "NONPROFIT_ADMIN", CERT_TENANTS.sponsor.id),
} as const;

/** Durable campus assignments (school_admin_assignments rows). */
export const CERT_ASSIGNMENTS = [
  { userId: CERT_USERS.schoolAdminMulti.id, tenantId: CERT_TENANTS.districtA.id, schoolId: CERT_SCHOOLS.auroraNorth.id, role: "SCHOOL_ADMIN", revoked: false },
  { userId: CERT_USERS.schoolAdminMulti.id, tenantId: CERT_TENANTS.districtA.id, schoolId: CERT_SCHOOLS.auroraSouth.id, role: "SCHOOL_ADMIN", revoked: false },
  { userId: CERT_USERS.schoolAdminNorth.id, tenantId: CERT_TENANTS.districtA.id, schoolId: CERT_SCHOOLS.auroraNorth.id, role: "SCHOOL_ADMIN", revoked: false },
  { userId: CERT_USERS.spedLead.id, tenantId: CERT_TENANTS.districtA.id, schoolId: CERT_SCHOOLS.auroraNorth.id, role: "SPED_LEAD", revoked: false },
  { userId: CERT_USERS.schoolAdminBoreal.id, tenantId: CERT_TENANTS.districtB.id, schoolId: CERT_SCHOOLS.borealMain.id, role: "SCHOOL_ADMIN", revoked: false },
  // The ONLY assignment this admin ever had — revoked. Their users.school_id
  // pin still names the campus, and the estate must refuse anyway.
  { userId: CERT_USERS.revokedAdmin.id, tenantId: CERT_TENANTS.districtA.id, schoolId: CERT_SCHOOLS.auroraSouth.id, role: "SCHOOL_ADMIN", revoked: true },
] as const;

/** Learner roster sizes per campus (name-prefixed, zero-padded, deterministic). */
export const CERT_ROSTERS = {
  auroraNorth: { prefix: "Cert North Learner", count: 30, withBaselineFirst: 12, withServicesFirst: 3 },
  auroraSouth: { prefix: "Cert South Learner", count: 12, withBaselineFirst: 4, withServicesFirst: 1 },
  borealMain: { prefix: "Cert Boreal Learner", count: 10, withBaselineFirst: 5, withServicesFirst: 0 },
} as const;

/** Every (tenant, school) pair must keep distinct ids — the invariant the
 *  matrix exists to prove. Throws at import time if violated. */
for (const school of Object.values(CERT_SCHOOLS)) {
  if (school.id === school.tenantId) {
    throw new Error(`certification fixture violates tenant≠school: ${school.name}`);
  }
}
