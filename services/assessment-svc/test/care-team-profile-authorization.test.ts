/**
 * Authorized care-team profile reads (four-area Discovery contract §2.4, §7;
 * P05) — REAL handlers (the service's own buildApp) against the migrated
 * database, one learner and every principal the review asked about.
 *
 * Pins:
 *   - guardians: the primary parent AND valid secondary guardians (a
 *     learner_parents seat, a canonical `guardian` grant) read the family
 *     view and acknowledge; a co-parent whose guardian grant was revoked
 *     beside a stale ACTIVE seat is denied on BOTH;
 *   - care-team view: teacher / therapist / caregiver audiences get only the
 *     fields their tiers allow (asserted on `omitted` AND on absent values),
 *     the caregiver is supports-only, and nothing adult-private reaches any
 *     care-team body;
 *   - canonical tombstones beat stale ACCEPTED legacy links (revoked /
 *     expired / suspended / narrowed), and narrowing a grant changes the
 *     SERVER response and its fingerprint;
 *   - `?role=` selects among proven audiences and never widens;
 *   - unrelated same-tenant roles, a wrong-school admin, a foreign tenant and
 *     learner tokens are denied, with the uniform body a missing learner
 *     also gets — on EVERY adult/raw surface, for every role in any tenant
 *     (no existence oracle; a reviewer role alone never earns a distinct
 *     code); an owner or guardian seat decides before a staff role claim;
 *     the raw sibling routes keep parents, co-parents, assigned
 *     reviewers and the SERVICE principal and refuse learner tokens and
 *     care-team professionals;
 *   - the professional review POST is school assignment alone: a guardian
 *     holding a reviewer role claim never approves their own child's
 *     revision; the synthesis and baseline writes answer a missing learner
 *     like an unauthorized one;
 *   - no care-team relationship without a base read is pointed at the
 *     care-team view (which would refuse it), and `readingDemand` never
 *     carries the reading independent level;
 *   - platform support needs x-support-reason (percent-encoded by browsers,
 *     decoded before it is audited) and every family / raw read is audited;
 *   - the governing revision survives >10 newer pending rows, revision and
 *     acknowledgement reads are tenant-scoped, a lookup failure is a 503
 *     authorization_unavailable, every response is private/no-store, and
 *     audit rows carry the actor and no field content;
 *   - baseline writes: a revoked professional can no longer drive a
 *     baseline; the learner still runs their own.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

// Skips without DATABASE_URL on ordinary runs; FAILS under
// AIVO_REQUIRE_DB_CERTIFICATION=1 instead of reporting a green skip.
const SKIP = dbSuiteSkip();

const SERVICE_TOKEN = `svc-${randomUUID()}`;
const FLAG = "AIVO_FEATURE_ADAPTIVE_BASELINE_V2";
let envBefore: { service?: string; flag?: string } = {};

/** Strings that exist only in adult-private fields of the seeded revision / acknowledgement. */
const PRIVATE_SENTINELS = [
  "GUARDIAN-PRIVATE-NOTE",
  "REVIEWER-PRIVATE-NOTE",
  "ACK-PRIVATE-NOTE",
  "EVIDENCE-ID-SECRET",
  "PROVENANCE-SECRET",
  "PARENT-REPORTED-DIAGNOSIS",
  "SYNTHESIS-STRENGTH",
  "SYNTHESIS-REGULATION",
  "INDEPENDENT-LEVEL",
  "SUPPORTED-LEVEL",
  "guardianAcknowledgement",
  "evidenceProvenance",
  "fieldProvenance",
  "reportedContext",
  "actorUserId",
  "Lovelace",
  // The co-parent's acknowledgement note (first test) — guardian-only once written.
  "Mornings are harder",
];
const IEP_ACCOMMODATION = "IEP extended time on tests";
/** The reading placement's independent level — withheld (independent_vs_supported) from every care-team role. */
const READING_INDEPENDENT_LEVEL = "3";
const BASE_ACCOMMODATION = "Directions read aloud";

let app: any;
let db: any;
let F: Awaited<ReturnType<typeof seed>>;

const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

async function seed(db: any) {
  const {
    tenants,
    users,
    learners,
    schools,
    schoolAdminAssignments,
    learnerAccessGrants,
    accessGrantPermissions,
    learnerCaregivers,
    learnerTherapists,
    learnerTeachers,
    learnerParents,
    caseloadAssignments,
    learnerAdaptiveProfiles,
    learnerProfileAcknowledgements,
    parentAssessments,
  } = await import("@aivo/db");
  const { signJWT, permissionsForPreset, getLearnerPermission } = await import("@aivo/security");

  // A multi-campus district tenant: a school admin's tenant membership alone
  // is NOT an assignment to the learner's campus.
  const [tA] = await db.insert(tenants).values({ name: uniq("p05-a"), type: "B2B_DISTRICT" } as any).returning();
  const [tB] = await db.insert(tenants).values({ name: uniq("p05-b"), type: "B2C_FAMILY" } as any).returning();
  const [schoolA] = await db.insert(schools).values({ tenantId: tA.id, name: uniq("school-a") } as any).returning();
  const [schoolB] = await db.insert(schools).values({ tenantId: tA.id, name: uniq("school-b") } as any).returning();

  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@p05.test`, emailVerified: true } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser(tA.id, "PARENT", "parent");
  const learnerUser = await mkUser(tA.id, "LEARNER", "kid");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tA.id,
      userId: learnerUser.id,
      parentId: parent.id,
      schoolId: schoolA.id,
      name: "Ada Lovelace",
      gradeLevel: "7",
    } as any)
    .returning();
  // Guardian consent — readiness fails closed without it (BD-1 item 2).
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tA.id, parentId: parent.id });
  // Requirement-grade parent assessment so the baseline start gates admit runs.
  await db.insert(parentAssessments).values({
    tenantId: tA.id,
    learnerId: learner.id,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    responses: {},
    completedAt: new Date(),
  } as any);

  const placement = (instructional: string, independent = "INDEPENDENT-LEVEL") => ({
    targetGrade: "7",
    currentIndependentLevel: independent,
    currentSupportedLevel: "SUPPORTED-LEVEL",
    currentInstructionalLevel: instructional,
    confidence: 0.7,
    evidenceSources: ["baseline_adaptive"],
    lastUpdatedAt: "2026-09-01T10:00:00.000Z",
    calibration: "band",
    bandLabel: "4-6",
    exactGradeEquivalent: null,
    precisionReason: "no_validated_cut_scores",
  });
  const [governing] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: tA.id,
      learnerId: learner.id,
      profileVersion: 1,
      enrolledGrade: "7",
      targetCurriculumGrade: "7",
      academicPlacements: {
        math: placement("6"),
        // The reading independent level is a real band here because the
        // baseline writer copies it into accessProfile.readingAccessLevel
        // (adaptive-profile-writer) — the one value a care-team reader must
        // never receive through `readingDemand`.
        reading: placement("5", READING_INDEPENDENT_LEVEL),
        writing: placement("4"),
        science: placement("9"),
      },
      accessProfile: { requiresReadAloud: true, instructionChunkSize: "short", readingAccessLevel: READING_INDEPENDENT_LEVEL },
      accommodations: [
        { source: "baseline", accommodation: BASE_ACCOMMODATION, required: false, confidence: 0.8 },
        { source: "iep", accommodation: IEP_ACCOMMODATION, required: true, confidence: 1 },
      ],
      evidenceProvenance: [{ source: "PROVENANCE-SECRET" }],
      fieldProvenance: { "accessProfile.responseMode": { evidenceIds: ["EVIDENCE-ID-SECRET"], sourceRoles: ["parent"] } },
      synthesisProfile: {
        communicationProfile: { expressiveForms: ["spoken"], aacAvailable: false, bySetting: [] },
        strengths: ["SYNTHESIS-STRENGTH"],
        regulationSupports: ["SYNTHESIS-REGULATION"],
        reportedContext: [
          { label: "PARENT-REPORTED-DIAGNOSIS", reportedByRole: "parent", evidenceIds: [], verificationStatus: "unverified_report" },
        ],
      },
      revisionReason: "baseline",
      reviewStatus: "approved",
      reviewNote: "REVIEWER-PRIVATE-NOTE",
      guardianReviewNote: "GUARDIAN-PRIVATE-NOTE",
      effectiveAt: new Date("2026-09-02T00:00:00.000Z"),
    } as any)
    .returning();
  await db.insert(learnerProfileAcknowledgements).values({
    tenantId: tA.id,
    learnerId: learner.id,
    profileRevisionId: governing.id,
    profileVersion: 1,
    actorUserId: parent.id,
    actorRole: "parent",
    decision: "context_added",
    note: "ACK-PRIVATE-NOTE",
  } as any);

  const grantWith = async (args: {
    userId: string;
    relationship: string;
    status?: string;
    expiresAt?: Date | null;
    permissions: { key: string; category?: string | null }[];
  }) => {
    const [grant] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId: tA.id,
        learnerId: learner.id,
        grantedBy: parent.id,
        userId: args.userId,
        relationship: args.relationship,
        invitationSource: "parent_invited",
        status: args.status ?? "ACCEPTED",
        expiresAt: args.expiresAt ?? null,
        ...(args.status === "REVOKED" ? { revokedAt: new Date(), revokedBy: parent.id } : {}),
        ...(args.status === "SUSPENDED" ? { suspendedAt: new Date() } : {}),
      } as any)
      .returning();
    for (const p of args.permissions) {
      await db.insert(accessGrantPermissions).values({
        grantId: grant.id,
        permissionKey: p.key,
        sensitiveCategory: p.category ?? null,
        grantedBy: parent.id,
      } as any);
    }
    return grant as { id: string };
  };
  const preset = (key: Parameters<typeof permissionsForPreset>[0]) =>
    permissionsForPreset(key).map((k) => ({ key: k, category: getLearnerPermission(k)?.sensitive ?? null }));
  const legacyTeacher = async (u: { id: string; email: string }, tenantId = tA.id) =>
    db.insert(learnerTeachers).values({
      tenantId,
      learnerId: learner.id,
      teacherEmail: u.email,
      teacherUserId: u.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
  const legacyCaregiver = async (u: { id: string; email: string }) =>
    db.insert(learnerCaregivers).values({
      tenantId: tA.id,
      learnerId: learner.id,
      caregiverEmail: u.email,
      caregiverUserId: u.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
  const legacyTherapist = async (u: { id: string; email: string }) =>
    db.insert(learnerTherapists).values({
      tenantId: tA.id,
      learnerId: learner.id,
      therapistEmail: u.email,
      therapistUserId: u.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
  const seat = async (u: { id: string; email: string }, status: string) =>
    db.insert(learnerParents).values({
      tenantId: tA.id,
      learnerId: learner.id,
      userId: u.id,
      parentEmail: u.email,
      isPrimary: false,
      source: "family_invitation",
      status,
      invitedBy: parent.id,
      acceptedAt: new Date(),
    } as any);

  // Guardians.
  const coParentSeat = await mkUser(tA.id, "PARENT", "coparent-seat");
  await seat(coParentSeat, "ACCEPTED");
  const coParentGrant = await mkUser(tA.id, "PARENT", "coparent-grant");
  await grantWith({ userId: coParentGrant.id, relationship: "guardian", permissions: [] });
  const coParentRevoked = await mkUser(tA.id, "PARENT", "coparent-revoked");
  await grantWith({ userId: coParentRevoked.id, relationship: "guardian", status: "REVOKED", permissions: [] });
  await seat(coParentRevoked, "ACTIVE");

  // Teachers (no teacher.* keys: relationship-only; tombstones decide).
  const teacher = await mkUser(tA.id, "TEACHER", "teacher");
  await legacyTeacher(teacher);
  const teacherWith = async (name: string, grant: { status: string; expiresAt?: Date | null }) => {
    const u = await mkUser(tA.id, "TEACHER", name);
    await legacyTeacher(u);
    await grantWith({ userId: u.id, relationship: "parent_invited_teacher", status: grant.status, expiresAt: grant.expiresAt ?? null, permissions: [] });
    return u;
  };
  const teacherRevoked = await teacherWith("teacher-revoked", { status: "REVOKED" });
  const teacherExpired = await teacherWith("teacher-expired", { status: "ACCEPTED", expiresAt: new Date(Date.now() - 60_000) });
  const teacherSuspended = await teacherWith("teacher-suspended", { status: "SUSPENDED" });
  const unrelatedTeacher = await mkUser(tA.id, "TEACHER", "teacher-unrelated");
  const foreignTeacher = await mkUser(tB.id, "TEACHER", "teacher-foreign");

  // Therapists.
  const therapistDefault = await mkUser(tA.id, "THERAPIST", "therapist-default");
  await legacyTherapist(therapistDefault); // parent-invited catalogue defaults
  const therapistClinical = await mkUser(tA.id, "THERAPIST", "therapist-clinical");
  const clinicalGrant = await grantWith({
    userId: therapistClinical.id,
    relationship: "parent_invited_therapist",
    permissions: preset("therapist.clinical_full"),
  });
  const therapistRevoked = await mkUser(tA.id, "THERAPIST", "therapist-revoked");
  await legacyTherapist(therapistRevoked);
  await grantWith({ userId: therapistRevoked.id, relationship: "parent_invited_therapist", status: "REVOKED", permissions: preset("therapist.clinical_full") });
  const caseloadTherapist = await mkUser(tA.id, "THERAPIST", "therapist-caseload");
  await db.insert(caseloadAssignments).values({
    tenantId: tA.id,
    therapistUserId: caseloadTherapist.id,
    learnerId: learner.id,
    organizationId: tA.id,
    status: "active",
    assignedBy: parent.id,
  } as any);

  // Caregivers.
  const cg = (name: string) => mkUser(tA.id, "CAREGIVER", name);
  const caregiverFull = await cg("caregiver-full");
  const fullGrant = await grantWith({ userId: caregiverFull.id, relationship: "caregiver", permissions: preset("caregiver.full_support") });
  const caregiverAcademic = await cg("caregiver-academic");
  await grantWith({ userId: caregiverAcademic.id, relationship: "caregiver", permissions: preset("caregiver.academic_only") });
  const caregiverSchedule = await cg("caregiver-schedule");
  await grantWith({ userId: caregiverSchedule.id, relationship: "caregiver", permissions: preset("caregiver.schedule_and_transport") });
  const caregiverRevoked = await cg("caregiver-revoked");
  await grantWith({ userId: caregiverRevoked.id, relationship: "caregiver", status: "REVOKED", permissions: preset("caregiver.full_support") });
  await legacyCaregiver(caregiverRevoked);
  const caregiverExpired = await cg("caregiver-expired");
  await grantWith({ userId: caregiverExpired.id, relationship: "caregiver", expiresAt: new Date(Date.now() - 60_000), permissions: preset("caregiver.full_support") });
  await legacyCaregiver(caregiverExpired);
  // Narrowed: the parent cut the canonical grant to schedule-only; the stale
  // ACCEPTED legacy link would synthesize the catalogue defaults if honoured.
  const caregiverNarrowed = await cg("caregiver-narrowed");
  await grantWith({ userId: caregiverNarrowed.id, relationship: "caregiver", permissions: preset("caregiver.schedule_and_transport") });
  await legacyCaregiver(caregiverNarrowed);
  const strangerCaregiver = await cg("caregiver-stranger");

  // One person, two relationships: a teacher link AND a narrow (academic-only)
  // caregiver grant — the two scopes must never mix.
  const dual = await mkUser(tA.id, "TEACHER", "teacher-and-caregiver");
  await legacyTeacher(dual);
  await grantWith({ userId: dual.id, relationship: "caregiver", permissions: preset("caregiver.academic_only") });

  // School-scoped reviewers.
  const assign = async (u: { id: string }, schoolId: string, role: string) =>
    db.insert(schoolAdminAssignments).values({ tenantId: tA.id, userId: u.id, schoolId, role } as any);
  const schoolAdmin = await mkUser(tA.id, "SCHOOL_ADMIN", "school-admin");
  await assign(schoolAdmin, schoolA.id, "SCHOOL_ADMIN");
  const wrongSchoolAdmin = await mkUser(tA.id, "SCHOOL_ADMIN", "school-admin-wrong");
  await assign(wrongSchoolAdmin, schoolB.id, "SCHOOL_ADMIN");
  const spedLead = await mkUser(tA.id, "SPED_LEAD", "sped-unassigned");
  const districtAdmin = await mkUser(tA.id, "DISTRICT_ADMIN", "district-admin");
  const platformAdmin = await mkUser(tA.id, "PLATFORM_ADMIN", "platform-admin");

  // Another district entirely: reviewers fully scoped to THEIR campus, and
  // family-side roles of another tenant — none holds any authority over the
  // learner, so none may learn from a denial that the learner id exists.
  const [tC] = await db.insert(tenants).values({ name: uniq("p05-c"), type: "B2B_DISTRICT" } as any).returning();
  const [schoolC] = await db.insert(schools).values({ tenantId: tC.id, name: uniq("school-c") } as any).returning();
  const foreignSchoolAdmin = await mkUser(tC.id, "SCHOOL_ADMIN", "school-admin-foreign");
  await db.insert(schoolAdminAssignments).values({ tenantId: tC.id, userId: foreignSchoolAdmin.id, schoolId: schoolC.id, role: "SCHOOL_ADMIN" } as any);
  const foreignSpedLead = await mkUser(tC.id, "SPED_LEAD", "sped-foreign");
  await db.insert(schoolAdminAssignments).values({ tenantId: tC.id, userId: foreignSpedLead.id, schoolId: schoolC.id, role: "SPED_LEAD" } as any);
  const foreignDistrictAdmin = await mkUser(tC.id, "DISTRICT_ADMIN", "district-admin-foreign");
  const foreignParent = await mkUser(tB.id, "PARENT", "parent-foreign");
  const foreignTherapist = await mkUser(tB.id, "THERAPIST", "therapist-foreign");
  const foreignCaregiver = await mkUser(tB.id, "CAREGIVER", "caregiver-foreign");

  const tok = (u: { id: string; email?: string }, role: string, tenantId = tA.id, extra: Record<string, unknown> = {}) =>
    signJWT({ sub: u.id, tenantId, role, ...(u.email ? { email: u.email } : {}), ...extra }, "10m");

  return {
    tenantA: tA.id,
    tenantB: tB.id,
    schoolA: schoolA.id,
    learnerId: learner.id,
    learnerUserId: learnerUser.id,
    governingId: governing.id as string,
    clinicalGrantId: clinicalGrant.id,
    fullGrantId: fullGrant.id,
    ids: { parent: parent.id, coParentSeat: coParentSeat.id, coParentGrant: coParentGrant.id, teacher: teacher.id, platformAdmin: platformAdmin.id, schoolAdmin: schoolAdmin.id },
    emails: { coParentSeat: coParentSeat.email },
    t: {
      parent: await tok(parent, "PARENT"),
      learner: await tok(learnerUser, "LEARNER", tA.id, { learnerId: learner.id }),
      learnerNoClaim: await tok(learnerUser, "LEARNER"),
      coParentSeat: await tok(coParentSeat, "PARENT"),
      coParentGrant: await tok(coParentGrant, "PARENT"),
      coParentRevoked: await tok(coParentRevoked, "PARENT"),
      teacher: await tok(teacher, "TEACHER"),
      teacherRevoked: await tok(teacherRevoked, "TEACHER"),
      teacherExpired: await tok(teacherExpired, "TEACHER"),
      teacherSuspended: await tok(teacherSuspended, "TEACHER"),
      unrelatedTeacher: await tok(unrelatedTeacher, "TEACHER"),
      foreignTeacher: await tok(foreignTeacher, "TEACHER", tB.id),
      therapistDefault: await tok(therapistDefault, "THERAPIST"),
      therapistClinical: await tok(therapistClinical, "THERAPIST"),
      therapistRevoked: await tok(therapistRevoked, "THERAPIST"),
      caseloadTherapist: await tok(caseloadTherapist, "THERAPIST"),
      caregiverFull: await tok(caregiverFull, "CAREGIVER"),
      caregiverAcademic: await tok(caregiverAcademic, "CAREGIVER"),
      caregiverSchedule: await tok(caregiverSchedule, "CAREGIVER"),
      caregiverRevoked: await tok(caregiverRevoked, "CAREGIVER"),
      caregiverExpired: await tok(caregiverExpired, "CAREGIVER"),
      caregiverNarrowed: await tok(caregiverNarrowed, "CAREGIVER"),
      strangerCaregiver: await tok(strangerCaregiver, "CAREGIVER"),
      dual: await tok(dual, "TEACHER"),
      schoolAdmin: await tok(schoolAdmin, "SCHOOL_ADMIN", tA.id, { schoolId: schoolA.id }),
      wrongSchoolAdmin: await tok(wrongSchoolAdmin, "SCHOOL_ADMIN", tA.id, { schoolId: schoolB.id }),
      spedLead: await tok(spedLead, "SPED_LEAD"),
      districtAdmin: await tok(districtAdmin, "DISTRICT_ADMIN"),
      platformAdmin: await tok(platformAdmin, "PLATFORM_ADMIN"),
      foreignSchoolAdmin: await tok(foreignSchoolAdmin, "SCHOOL_ADMIN", tC.id, { schoolId: schoolC.id }),
      foreignSpedLead: await tok(foreignSpedLead, "SPED_LEAD", tC.id, { schoolId: schoolC.id }),
      foreignDistrictAdmin: await tok(foreignDistrictAdmin, "DISTRICT_ADMIN", tC.id),
      foreignParent: await tok(foreignParent, "PARENT", tB.id),
      foreignTherapist: await tok(foreignTherapist, "THERAPIST", tB.id),
      foreignCaregiver: await tok(foreignCaregiver, "CAREGIVER", tB.id),
      // The learner's own guardians holding a staff role claim.
      ownerAsSchoolAdmin: await tok(parent, "SCHOOL_ADMIN", tA.id, { schoolId: schoolB.id }),
      ownerAsDistrictAdmin: await tok(parent, "DISTRICT_ADMIN"),
      coParentSeatAsSpedLead: await tok(coParentSeat, "SPED_LEAD"),
    },
  };
}

function inject(method: "GET" | "POST", url: string, token?: string, extra: { headers?: Record<string, string>; payload?: unknown } = {}) {
  return app.inject({
    method,
    url,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(extra.headers ?? {}) },
    ...(extra.payload !== undefined ? { payload: extra.payload } : {}),
  });
}
const base = () => `/api/assessments/learner/${F.learnerId}/profile`;
const careTeam = (token: string, role?: string, learnerId = F.learnerId) =>
  inject("GET", `/api/assessments/learner/${learnerId}/profile/care-team-view${role ? `?role=${role}` : ""}`, token);
const familyView = (token: string, learnerId = F.learnerId, headers: Record<string, string> = {}) =>
  inject("GET", `/api/assessments/learner/${learnerId}/profile/family-view`, token, { headers });

function assertDenied(res: any, code: string, label: string) {
  assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
  assert.deepEqual(res.json(), { error: "Access denied", code }, label);
  for (const s of PRIVATE_SENTINELS) assert.equal(res.body.includes(s), false, `${label} leaked ${s}`);
}

function assertNoAdultPrivate(body: string, label: string) {
  for (const s of PRIVATE_SENTINELS) assert.equal(body.includes(s), false, `${label} leaked ${s}`);
}

async function auditRows(eventType: string, learnerId = F.learnerId) {
  const { auditEvents } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  return db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, eventType), sql`${auditEvents.details}->>'learnerId' = ${learnerId}`));
}

before(async () => {
  if (SKIP) return;
  envBefore = { service: process.env.INTERNAL_SERVICE_TOKEN, flag: process.env[FLAG] };
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  process.env[FLAG] = "true";
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  db = createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp(db);
  await app.ready();
  F = await seed(db);
});

after(async () => {
  if (SKIP) return;
  if (envBefore.service === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = envBefore.service;
  if (envBefore.flag === undefined) delete process.env[FLAG];
  else process.env[FLAG] = envBefore.flag;
  await app?.close();
  await db?.$client?.end?.({ timeout: 2 });
});

test("guardians: the primary parent and valid secondary guardians read and acknowledge; a revoked co-parent is denied on both", { skip: SKIP }, async () => {
  for (const [label, token] of [
    ["parent", F.t.parent],
    ["co-parent seat", F.t.coParentSeat],
    ["co-parent guardian grant", F.t.coParentGrant],
  ] as const) {
    const res = await familyView(token);
    assert.equal(res.statusCode, 200, `${label}: ${res.body}`);
    const body = res.json() as any;
    assert.equal(body.revisionId, F.governingId, label);
    assert.equal(body.authorization.audience, "guardian", label);
    assert.match(body.authorization.fingerprint, /^[0-9a-f]{16}$/, label);
    assert.equal(res.headers["cache-control"], "private, no-store", label);
    // The guardian tier is the whole 1.0 wire, acknowledgement included.
    assert.equal(body.guardianAcknowledgement.note, "ACK-PRIVATE-NOTE", label);
  }

  const revokedView = await familyView(F.t.coParentRevoked);
  assertDenied(revokedView, "policy.denied_status_revoked", "revoked co-parent view");
  const revokedAck = await inject("POST", `${base()}/revisions/${F.governingId}/acknowledge`, F.t.coParentRevoked, {
    payload: { decision: "approved" },
  });
  assert.equal(revokedAck.statusCode, 403, revokedAck.body);
  assert.deepEqual(revokedAck.json(), { error: "guardian_seat_required", code: "policy.denied_status_revoked" });

  // A secondary guardian acknowledges; the receipt and the audit row name them.
  const { learnerProfileAcknowledgements } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const seatAck = await inject("POST", `${base()}/revisions/${F.governingId}/acknowledge`, F.t.coParentSeat, {
    payload: { decision: "changes_requested", note: "Mornings are harder" },
  });
  assert.equal(seatAck.statusCode, 200, seatAck.body);
  const grantAck = await inject("POST", `${base()}/revisions/${F.governingId}/acknowledge`, F.t.coParentGrant, {
    payload: { decision: "context_added" },
  });
  assert.equal(grantAck.statusCode, 200, grantAck.body);
  const receipts = await db
    .select()
    .from(learnerProfileAcknowledgements)
    .where(and(eq(learnerProfileAcknowledgements.learnerId, F.learnerId), eq(learnerProfileAcknowledgements.profileRevisionId, F.governingId)));
  const bySeat = receipts.find((r: any) => r.actorUserId === F.ids.coParentSeat);
  const byGrant = receipts.find((r: any) => r.actorUserId === F.ids.coParentGrant);
  assert.equal(bySeat.actorRole, "guardian");
  assert.ok(bySeat.relationshipId, "a seat-backed guardian records the learner_parents seat");
  assert.equal(byGrant.actorRole, "guardian");
  assert.equal(byGrant.relationshipId, null, "a grant-only guardian has no seat row");
  const ackAudits = await auditRows("PROFILE_GUARDIAN_ACKNOWLEDGED");
  const actors = ackAudits.map((r: any) => r.userId);
  assert.ok(actors.includes(F.ids.coParentSeat), "the acknowledging actor is recorded (was NULL)");
  assert.ok(actors.includes(F.ids.coParentGrant));
  assert.ok(ackAudits.every((r: any) => r.userId !== null));
});

test("care-team view: each audience gets only its permitted fields, never the parent payload", { skip: SKIP }, async () => {
  const teacher = await careTeam(F.t.teacher);
  assert.equal(teacher.statusCode, 200, teacher.body);
  assert.equal(teacher.headers["cache-control"], "private, no-store");
  const tb = teacher.json() as any;
  assert.equal(tb.role, "teacher");
  assert.equal(tb.learnerLabel, "Ada");
  assert.equal(tb.revisionId, F.governingId);
  assert.deepEqual(tb.areas.map((a: any) => a.key), ["math", "ela", "speech", "sel"]);
  assert.deepEqual([tb.areas[0].classTarget, tb.areas[0].instructionalStart], ["7", "6"]);
  assert.deepEqual([tb.areas[1].classTarget, tb.areas[1].instructionalStart], ["7", "4"]);
  // The only governed reading demand IS the reading independent level (the
  // writer copies it), and independent_vs_supported is omitted: never sent.
  assert.equal(tb.readingDemand, null);
  assert.equal(teacher.body.includes(`"${READING_INDEPENDENT_LEVEL}"`), false, "the reading independent level reached a teacher");
  assert.ok(tb.areas[0].supports.includes("read_aloud"));
  assert.ok(tb.areas[0].supports.includes(IEP_ACCOMMODATION), "teachers keep the accommodations they implement");
  assert.deepEqual(tb.omitted, ["independent_vs_supported", "guardian_notes", "evidence_provenance"]);
  assert.deepEqual(tb.authorization.audience, "teacher");
  assertNoAdultPrivate(teacher.body, "teacher");
  // Exactly the contract's keys (serializer allowlist).
  assert.deepEqual(Object.keys(tb).sort(), [
    "approvedAt", "areas", "authorization", "communication", "learnerLabel", "omitted",
    "profileVersion", "readingDemand", "revisionId", "role", "sel",
  ]);
  // The teacher's surface is this one: the family view says so.
  assertDenied(await familyView(F.t.teacher), "policy.denied_not_in_scope", "teacher family view");

  // Parent-invited therapist at the catalogue defaults: no assessment results, no clinical key.
  const therapist = (await careTeam(F.t.therapistDefault)).json() as any;
  assert.equal(therapist.role, "therapist");
  assert.ok(therapist.omitted.includes("academic_levels"));
  assert.ok(therapist.omitted.includes("clinical_supports"));
  for (const area of therapist.areas) {
    assert.equal(area.classTarget, null);
    assert.equal(area.instructionalStart, null);
  }
  assert.equal(therapist.readingDemand, null);
  assert.equal(therapist.areas[0].supports.includes(IEP_ACCOMMODATION), false);
  assert.ok(therapist.areas[0].supports.includes(BASE_ACCOMMODATION));

  // An active district caseload holds every grant tier.
  const caseloadRes = await careTeam(F.t.caseloadTherapist);
  const caseload = caseloadRes.json() as any;
  assert.equal(caseload.areas[0].instructionalStart, "6");
  assert.equal(caseload.readingDemand, null);
  assert.equal(caseloadRes.body.includes(`"${READING_INDEPENDENT_LEVEL}"`), false, "the reading independent level reached a therapist");
  assert.ok(caseload.areas[0].supports.includes(IEP_ACCOMMODATION));
  assert.deepEqual(caseload.omitted, ["independent_vs_supported", "guardian_notes", "evidence_provenance"]);

  // Caregiver with the full-support preset: supports-only in v1 (no levels),
  // clinical supports granted by the clinical category.
  const full = await careTeam(F.t.caregiverFull);
  assert.equal(full.statusCode, 200, full.body);
  const fb = full.json() as any;
  assert.equal(fb.role, "caregiver");
  assert.deepEqual(fb.omitted, ["academic_levels", "independent_vs_supported", "guardian_notes", "evidence_provenance"]);
  for (const area of fb.areas) {
    assert.equal(area.classTarget, null);
    assert.equal(area.instructionalStart, null);
  }
  assert.equal(fb.readingDemand, null);
  assert.ok(fb.areas[0].supports.includes(IEP_ACCOMMODATION));
  assertNoAdultPrivate(full.body, "caregiver");

  // Academic-only preset: base read via progress/assessments, but no profile
  // key (communication / SEL) and no clinical category.
  const academic = (await careTeam(F.t.caregiverAcademic)).json() as any;
  assert.deepEqual(academic.omitted, [
    "academic_levels", "independent_vs_supported", "guardian_notes", "evidence_provenance",
    "sel_skills", "communication_dimensions", "clinical_supports",
  ]);
  assert.equal(academic.areas[0].supports.includes(IEP_ACCOMMODATION), false);

  // Schedule-and-transport only: no base read key at all — and so no profile
  // surface anywhere: the family view and the raw surfaces must not point it
  // at the care-team view (not_in_scope) that then refuses it (a dead end).
  assertDenied(await careTeam(F.t.caregiverSchedule), "policy.denied_no_grant", "schedule-only caregiver");
  assertDenied(await familyView(F.t.caregiverSchedule), "policy.denied_no_grant", "schedule-only caregiver family view");
  assertDenied(
    await inject("GET", `${base()}/revisions/latest?status=any`, F.t.caregiverSchedule),
    "policy.denied_no_grant",
    "schedule-only caregiver raw revision",
  );
});

test("canonical tombstones beat stale ACCEPTED legacy links on every profile surface", { skip: SKIP }, async () => {
  const cases: Array<[string, string, string]> = [
    ["revoked teacher grant + legacy link", F.t.teacherRevoked, "policy.denied_status_revoked"],
    ["expired teacher grant + legacy link", F.t.teacherExpired, "policy.denied_status_expired"],
    ["suspended teacher grant + legacy link", F.t.teacherSuspended, "policy.denied_status_suspended"],
    ["revoked therapist grant + legacy link", F.t.therapistRevoked, "policy.denied_status_revoked"],
    ["revoked caregiver grant + legacy link", F.t.caregiverRevoked, "policy.denied_status_revoked"],
    ["expired caregiver grant + legacy link", F.t.caregiverExpired, "policy.denied_status_expired"],
    ["narrowed caregiver grant + legacy link", F.t.caregiverNarrowed, "policy.denied_no_grant"],
  ];
  for (const [label, token, code] of cases) {
    assertDenied(await careTeam(token), code, `${label} care-team view`);
    const view = await familyView(token);
    assert.equal(view.statusCode, 403, `${label} family view`);
    assertNoAdultPrivate(view.body, `${label} family view`);
    const raw = await inject("GET", `${base()}/revisions/latest?status=any`, token);
    assert.equal(raw.statusCode, 403, `${label} raw revision`);
    assertNoAdultPrivate(raw.body, `${label} raw revision`);
    // No tombstoned or narrowed relationship is told to use the care-team
    // view (not_in_scope): that view just denied it — the pointer would
    // dead-end the client.
    assert.notEqual((view.json() as any).code, "policy.denied_not_in_scope", `${label} family view points at a denied surface`);
    assert.notEqual((raw.json() as any).code, "policy.denied_not_in_scope", `${label} raw revision points at a denied surface`);
  }
});

test("narrowing a grant changes the server response and the fingerprint", { skip: SKIP }, async () => {
  const { accessGrantPermissions } = await import("@aivo/db");
  const { and, eq, inArray } = await import("drizzle-orm");

  const before = (await careTeam(F.t.therapistClinical)).json() as any;
  assert.equal(before.role, "therapist");
  assert.equal(before.areas[0].instructionalStart, "6");
  assert.ok(before.areas[0].supports.includes(IEP_ACCOMMODATION));
  assert.deepEqual(before.omitted, ["independent_vs_supported", "guardian_notes", "evidence_provenance"]);

  await db
    .delete(accessGrantPermissions)
    .where(and(eq(accessGrantPermissions.grantId, F.clinicalGrantId), eq(accessGrantPermissions.permissionKey, "therapist.assessments.view")));
  const noLevels = (await careTeam(F.t.therapistClinical)).json() as any;
  assert.equal(noLevels.areas[0].classTarget, null);
  assert.equal(noLevels.areas[0].instructionalStart, null);
  assert.equal(noLevels.readingDemand, null);
  assert.ok(noLevels.omitted.includes("academic_levels"));
  assert.notEqual(noLevels.authorization.fingerprint, before.authorization.fingerprint);

  await db
    .delete(accessGrantPermissions)
    .where(
      and(
        eq(accessGrantPermissions.grantId, F.clinicalGrantId),
        inArray(accessGrantPermissions.permissionKey, ["therapist.support_plan.view", "therapist.accommodations.view"]),
      ),
    );
  const noClinical = (await careTeam(F.t.therapistClinical)).json() as any;
  assert.ok(noClinical.omitted.includes("clinical_supports"));
  assert.equal(noClinical.areas[0].supports.includes(IEP_ACCOMMODATION), false);
  assert.notEqual(noClinical.authorization.fingerprint, noLevels.authorization.fingerprint);

  // A caregiver narrowed off the clinical keys loses the clinical supports.
  const cgBefore = (await careTeam(F.t.caregiverFull)).json() as any;
  await db
    .delete(accessGrantPermissions)
    .where(
      and(
        eq(accessGrantPermissions.grantId, F.fullGrantId),
        inArray(accessGrantPermissions.permissionKey, ["caregiver.support_plan.view", "caregiver.interventions.view"]),
      ),
    );
  const cgAfter = (await careTeam(F.t.caregiverFull)).json() as any;
  assert.equal(cgBefore.omitted.includes("clinical_supports"), false);
  assert.ok(cgAfter.omitted.includes("clinical_supports"));
  assert.equal(cgAfter.areas[0].supports.includes(IEP_ACCOMMODATION), false);
  assert.notEqual(cgAfter.authorization.fingerprint, cgBefore.authorization.fingerprint);
});

test("?role= selects among the caller's proven audiences and never widens", { skip: SKIP }, async () => {
  const asTeacher = (await careTeam(F.t.dual)).json() as any;
  assert.equal(asTeacher.role, "teacher", "the role claim picks the default audience");
  assert.equal(asTeacher.areas[0].instructionalStart, "6");
  const asCaregiver = (await careTeam(F.t.dual, "caregiver")).json() as any;
  assert.equal(asCaregiver.role, "caregiver");
  assert.equal(asCaregiver.authorization.audience, "caregiver");
  assert.equal(asCaregiver.areas[0].instructionalStart, null, "the caregiver audience's tiers, not the teacher's");
  // Tiers come from the caregiver grant ALONE: the live teacher link must not
  // lend it the profile / clinical tiers the academic-only grant lacks.
  assert.deepEqual(asCaregiver.omitted, [
    "academic_levels", "independent_vs_supported", "guardian_notes", "evidence_provenance",
    "sel_skills", "communication_dimensions", "clinical_supports",
  ]);
  assert.equal(asCaregiver.areas[0].supports.includes(IEP_ACCOMMODATION), false);
  assert.ok(asTeacher.areas[0].supports.includes(IEP_ACCOMMODATION));
  assert.notEqual(asCaregiver.authorization.fingerprint, asTeacher.authorization.fingerprint);

  assertDenied(await careTeam(F.t.caregiverFull, "teacher"), "policy.denied_not_in_scope", "caregiver asking for teacher");
  assertDenied(await careTeam(F.t.teacher, "therapist"), "policy.denied_not_in_scope", "teacher asking for therapist");
  assertDenied(await careTeam(F.t.dual, "therapist"), "policy.denied_not_in_scope", "dual asking for therapist");
});

test("unrelated, wrong-school and foreign principals are denied with the same body a missing learner gets", { skip: SKIP }, async () => {
  const missing = randomUUID();
  const uniform = { error: "Access denied", code: "policy.denied_no_grant" };
  for (const [label, token] of [
    ["same-tenant unrelated teacher", F.t.unrelatedTeacher],
    ["same-tenant stranger caregiver", F.t.strangerCaregiver],
    ["foreign-tenant teacher", F.t.foreignTeacher],
  ] as const) {
    for (const res of [await careTeam(token), await familyView(token), await inject("GET", `${base()}/revisions/latest?status=any`, token)]) {
      assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
      assert.deepEqual(res.json(), uniform, label);
    }
    // A learner id that names nothing answers byte-identically (no existence oracle).
    const nothing = await careTeam(token, undefined, missing);
    assert.equal(nothing.statusCode, 403);
    assert.equal(nothing.body, (await careTeam(token)).body, label);
    assert.equal((await familyView(token, missing)).body, (await familyView(token)).body, label);
  }

  // School / district admins and SPED leads hold no family or care-team view.
  // A reviewer whose school scope covers the learner is pointed at its own
  // (raw review) surface; one without that scope gets the uniform no-grant —
  // the role claim alone never confirms the learner exists.
  for (const [label, token] of [
    ["school admin", F.t.schoolAdmin],
    ["district admin", F.t.districtAdmin],
  ] as const) {
    assertDenied(await familyView(token), "policy.denied_not_in_scope", `${label} family view`);
    assertDenied(await careTeam(token), "policy.denied_not_in_scope", `${label} care-team view`);
  }
  for (const [label, token] of [
    ["wrong-school admin", F.t.wrongSchoolAdmin],
    ["unassigned sped lead", F.t.spedLead],
  ] as const) {
    assertDenied(await familyView(token), "policy.denied_no_grant", `${label} family view`);
    assertDenied(await careTeam(token), "policy.denied_no_grant", `${label} care-team view`);
  }
  // Raw review surfaces only with an assignment to the learner's campus.
  const assigned = await inject("GET", `${base()}/revisions/latest?status=any`, F.t.schoolAdmin);
  assert.equal(assigned.statusCode, 200, assigned.body);
  const district = await inject("GET", `${base()}/revisions/latest?status=any`, F.t.districtAdmin);
  assert.equal(district.statusCode, 200, district.body);
  assertDenied(await inject("GET", `${base()}/revisions/latest?status=any`, F.t.wrongSchoolAdmin), "policy.denied_no_grant", "wrong-school admin");
  assertDenied(await inject("GET", `${base()}/revisions/latest?status=any`, F.t.spedLead), "policy.denied_no_grant", "unassigned sped lead");
});

test("no existence oracle: a real learner and an id that names nothing answer byte-identically on every adult/raw surface", { skip: SKIP }, async () => {
  const missing = randomUUID();
  const surfaces = (id: string): Array<[string, "GET" | "POST", string, unknown?]> => [
    ["family view", "GET", `/api/assessments/learner/${id}/profile/family-view`],
    ["care-team view", "GET", `/api/assessments/learner/${id}/profile/care-team-view`],
    ["latest revision", "GET", `/api/assessments/learner/${id}/profile/revisions/latest?status=any`],
    ["revision history", "GET", `/api/assessments/learner/${id}/profile/revisions`],
    ["evidence", "GET", `/api/assessments/learner/${id}/profile/evidence`],
    ["dual-read", "GET", `/api/assessments/learner/${id}/profile/dual-read`],
    ["baseline adaptive profile", "GET", `/api/baseline/${id}/adaptive-profile`],
    ["learning-profile record", "GET", `/api/assessments/learner-profile/${id}`],
    ["acknowledge", "POST", `/api/assessments/learner/${id}/profile/revisions/${F.governingId}/acknowledge`, { decision: "approved" }],
  ];
  const principals: Array<[string, string]> = [
    // Another district's fully scoped reviewers: the role must not confirm
    // that a learner of any other tenant exists.
    ["foreign school admin", F.t.foreignSchoolAdmin],
    ["foreign sped lead", F.t.foreignSpedLead],
    ["foreign district admin", F.t.foreignDistrictAdmin],
    ["foreign parent", F.t.foreignParent],
    ["foreign teacher", F.t.foreignTeacher],
    ["foreign therapist", F.t.foreignTherapist],
    ["foreign caregiver", F.t.foreignCaregiver],
    // Same tenant, no scope over this learner.
    ["wrong-school admin", F.t.wrongSchoolAdmin],
    ["unassigned sped lead", F.t.spedLead],
    ["unrelated teacher", F.t.unrelatedTeacher],
    ["stranger caregiver", F.t.strangerCaregiver],
    // Learner sessions: refused from the claims, before any lookup.
    ["learner (learnerId claim)", F.t.learner],
    ["learner (role only)", F.t.learnerNoClaim],
  ];
  const real = surfaces(F.learnerId);
  const fake = surfaces(missing);
  for (const [who, token] of principals) {
    for (let i = 0; i < real.length; i += 1) {
      const [surface, method, url, payload] = real[i];
      const extra = payload !== undefined ? { payload } : {};
      const a = await inject(method, url, token, extra);
      const b = await inject(method, fake[i][2], token, extra);
      assert.equal(a.statusCode, 403, `${who} ${surface}: ${a.body}`);
      assert.equal(b.statusCode, a.statusCode, `${who} ${surface}: status differs for a missing learner`);
      assert.equal(b.body, a.body, `${who} ${surface}: body differs for a missing learner`);
      assertNoAdultPrivate(a.body, `${who} ${surface}`);
    }
  }
});

test("ownership and guardian seats decide before a staff role claim", { skip: SKIP }, async () => {
  for (const [label, token] of [
    ["owner as school admin (other campus)", F.t.ownerAsSchoolAdmin],
    ["owner as district admin", F.t.ownerAsDistrictAdmin],
    ["co-parent seat as sped lead", F.t.coParentSeatAsSpedLead],
  ] as const) {
    const res = await familyView(token);
    assert.equal(res.statusCode, 200, `${label}: ${res.body}`);
    const body = res.json() as any;
    assert.equal(body.revisionId, F.governingId, label);
    assert.equal(body.authorization.audience, "guardian", label);
    // Their profile surface is the family view — the care-team view says so.
    assertDenied(await careTeam(token), "policy.denied_not_in_scope", `${label} care-team view`);
  }
});

test("learner tokens never read an adult or raw profile surface", { skip: SKIP }, async () => {
  const rawPaths = [
    `${base()}/family-view`,
    `${base()}/care-team-view`,
    `${base()}/revisions`,
    `${base()}/revisions/latest?status=any`,
    `${base()}/revisions/latest?status=approved`,
    `${base()}/evidence`,
    `${base()}/dual-read`,
    `/api/baseline/${F.learnerId}/adaptive-profile`,
    `/api/assessments/learner-profile/${F.learnerId}`,
  ];
  for (const token of [F.t.learner, F.t.learnerNoClaim]) {
    for (const path of rawPaths) {
      const res = await inject("GET", path, token);
      assert.equal(res.statusCode, 403, `${path}: ${res.body}`);
      assert.deepEqual(res.json(), { error: "Access denied", code: "learner_token_refused" }, path);
    }
  }
  // Addressed by the learner's users.id (the routes' dual addressing) too.
  const byUserId = await inject("GET", `/api/assessments/learner/${F.learnerUserId}/profile/revisions/latest?status=any`, F.t.learner);
  assert.equal(byUserId.statusCode, 403);
});

test("raw routes keep parents, co-parents, reviewers and the service principal; refuse care-team professionals", { skip: SKIP }, async () => {
  // The learning-profile record behind GET /api/assessments/learner-profile/:id.
  const { learnerProfiles } = await import("@aivo/db");
  await db
    .insert(learnerProfiles)
    .values({ tenantId: F.tenantA, learnerId: F.learnerId, thetaPlacement: 0.42, itemsAdministered: 12 } as any)
    .onConflictDoNothing();
  for (const [label, token] of [
    ["parent", F.t.parent],
    ["co-parent seat", F.t.coParentSeat],
  ] as const) {
    for (const path of [
      `${base()}/revisions/latest?status=any`,
      `${base()}/revisions`,
      `${base()}/evidence`,
      `${base()}/dual-read`,
      `/api/baseline/${F.learnerId}/adaptive-profile`,
      `/api/assessments/learner-profile/${F.learnerId}`,
    ]) {
      const res = await inject("GET", path, token);
      assert.equal(res.statusCode, 200, `${label} ${path}: ${res.body}`);
      assert.equal(res.headers["cache-control"], "private, no-store", `${label} ${path}`);
    }
    const record = (await inject("GET", `/api/assessments/learner-profile/${F.learnerId}`, token)).json() as any;
    assert.equal(record.learnerId, F.learnerId, label);
    assert.equal(record.thetaPlacement, 0.42, label);
  }
  // The full-row raw reads send the revision as stored — minus the
  // server-side-only measurement lineage (migration 0296) and each
  // placement's measurement record (θ / SE), whatever the measuring writer
  // records there.
  {
    const { learnerAdaptiveProfiles } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const lineage = (value: Record<string, unknown> | null) =>
      db.update(learnerAdaptiveProfiles).set({ measurementLineage: value } as any).where(eq(learnerAdaptiveProfiles.learnerId, F.learnerId));
    await lineage({ kernelVersion: "LINEAGE-SERVER-ONLY", bankContentHash: "LINEAGE-SERVER-ONLY" });
    const stored = await db
      .select({ id: learnerAdaptiveProfiles.id, academicPlacements: learnerAdaptiveProfiles.academicPlacements })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, F.learnerId));
    for (const r of stored) {
      const withMeasurement: Record<string, unknown> = {};
      for (const [k, p] of Object.entries((r.academicPlacements ?? {}) as Record<string, any>)) {
        withMeasurement[k] = { ...p, measurement: { theta: "THETA-SERVER-ONLY", standardError: "THETA-SERVER-ONLY" } };
      }
      await db.update(learnerAdaptiveProfiles).set({ academicPlacements: withMeasurement } as any).where(eq(learnerAdaptiveProfiles.id, r.id));
    }
    try {
      const reads = [
        [await inject("GET", `${base()}/revisions/latest?status=any`, F.t.parent), "revision"],
        [await inject("GET", `/api/baseline/${F.learnerId}/adaptive-profile`, F.t.parent), "profile"],
        [
          await inject("GET", `${base()}/revisions/latest?status=approved`, undefined, {
            headers: { "x-service-token": SERVICE_TOKEN, "x-internal-service": "web-bff" },
          }),
          "revision",
        ],
      ] as const;
      for (const [res, key] of reads) {
        assert.equal(res.statusCode, 200, res.body);
        const row = (res.json() as any)[key];
        assert.ok(row.id && "guardianReviewNote" in row && "academicPlacements" in row, `${key}: the stored row`);
        assert.equal("measurementLineage" in row, false, `${key}: no lineage key`);
        assert.doesNotMatch(res.body, /LINEAGE-SERVER-ONLY/, key);
        assert.doesNotMatch(res.body, /THETA-SERVER-ONLY/, `${key}: no placement measurement (θ / SE)`);
        assert.ok(Object.keys(row.academicPlacements).length > 0, `${key}: the placements themselves are sent`);
      }
    } finally {
      await lineage(null);
      for (const r of stored) {
        await db.update(learnerAdaptiveProfiles).set({ academicPlacements: r.academicPlacements } as any).where(eq(learnerAdaptiveProfiles.id, r.id));
      }
    }
  }
  // The guardian's raw row still carries the guardian note (the seeded one,
  // or the co-parent's changes_requested note when the first test ran) and
  // the reviewer's note — the raw surface is theirs.
  const own = (await inject("GET", `${base()}/revisions/latest?status=any`, F.t.parent)).json() as any;
  assert.ok(["GUARDIAN-PRIVATE-NOTE", "Mornings are harder"].includes(own.revision.guardianReviewNote));
  assert.equal(own.revision.reviewNote, "REVIEWER-PRIVATE-NOTE");

  for (const [label, token] of [
    ["teacher", F.t.teacher],
    ["therapist", F.t.therapistDefault],
    ["caseload therapist", F.t.caseloadTherapist],
    ["caregiver", F.t.caregiverFull],
  ] as const) {
    for (const path of [
      `${base()}/revisions/latest?status=any`,
      `${base()}/evidence`,
      `${base()}/dual-read`,
      `/api/baseline/${F.learnerId}/adaptive-profile`,
      `/api/assessments/learner-profile/${F.learnerId}`,
    ]) {
      assertDenied(await inject("GET", path, token), "policy.denied_not_in_scope", `${label} ${path}`);
    }
  }

  // The web brain build's SERVICE principal keeps its raw read…
  const service = await inject("GET", `${base()}/revisions/latest?status=approved`, undefined, {
    headers: { "x-service-token": SERVICE_TOKEN, "x-internal-service": "web-bff" },
  });
  assert.equal(service.statusCode, 200, service.body);
  assert.equal((service.json() as any).revision.id, F.governingId);
  // …but holds no guardian or care-team audience, and its denial is audited
  // (a "service:<name>" subject is not a users.id: user_id stays NULL instead
  // of failing the insert).
  const deniedBefore = (await auditRows("PROFILE_READ_DENIED")).length;
  const serviceView = await inject("GET", `${base()}/family-view`, undefined, {
    headers: { "x-service-token": SERVICE_TOKEN, "x-internal-service": "web-bff" },
  });
  assertDenied(serviceView, "policy.denied_not_in_scope", "service family view");
  const denied = await auditRows("PROFILE_READ_DENIED");
  assert.equal(denied.length, deniedBefore + 1);
  const serviceRow = denied.find((r: any) => r.details?.callerRole === "SERVICE");
  assert.ok(serviceRow, "the service denial is audited");
  assert.equal(serviceRow.userId, null);
});

test("platform support needs x-support-reason and every support read is audited", { skip: SKIP }, async () => {
  assertDenied(await familyView(F.t.platformAdmin), "admin_requires_reason", "support without reason");
  assertDenied(await inject("GET", `${base()}/revisions/latest?status=any`, F.t.platformAdmin), "admin_requires_reason", "raw without reason");
  const withReason = await familyView(F.t.platformAdmin, F.learnerId, { "x-support-reason": "ticket 4411: parent reports blank profile" });
  assert.equal(withReason.statusCode, 200, withReason.body);
  assert.equal((withReason.json() as any).authorization.audience, "platform_support");
  const rows = await auditRows("PROFILE_SUPPORT_ACCESS_READ");
  const row = rows.find((r: any) => r.userId === F.ids.platformAdmin);
  assert.ok(row, "the support read is audited with the actor");
  assert.equal(row.details.surface, "family_view");
  assert.equal(row.details.supportReason, "ticket 4411: parent reports blank profile");
  // Support never impersonates a care-team audience.
  const careTeamSupport = await inject("GET", `${base()}/care-team-view`, F.t.platformAdmin, {
    headers: { "x-support-reason": "ticket 4411" },
  });
  assertDenied(careTeamSupport, "policy.denied_not_in_scope", "support care-team view");

  // Every RAW support read is audited too, naming the raw surface and the
  // route. A browser sends the reason percent-encoded (header values are
  // ByteStrings, and support staff write in every UI language); the audited
  // reason is the decoded text. A reason that is not percent-encoding (a
  // plain header from another client) is audited as sent.
  const rawReads: Array<[string, string, string]> = [
    [`${base()}/revisions/latest?status=any`, "/api/assessments/learner/:learnerId/profile/revisions/latest", "チケット 4411: 空のプロフィール"],
    [`${base()}/evidence`, "/api/assessments/learner/:learnerId/profile/evidence", "تذكرة 4412"],
    [`/api/baseline/${F.learnerId}/adaptive-profile`, "/api/baseline/:learnerId/adaptive-profile", "ticket 4413: 50% of the profile is blank"],
    [`/api/assessments/learner-profile/${F.learnerId}`, "/api/assessments/learner-profile/:learnerId", "टिकट 4414"],
  ];
  for (const [path, route, reason] of rawReads) {
    const plain = reason.startsWith("ticket 4413");
    const res = await inject("GET", path, F.t.platformAdmin, {
      headers: { "x-support-reason": plain ? reason : encodeURIComponent(reason) },
    });
    // 404 only when an earlier test has not seeded the learning-profile record.
    assert.ok([200, 404].includes(res.statusCode), `${path}: ${res.body}`);
    const audited = (await auditRows("PROFILE_SUPPORT_ACCESS_READ")).filter(
      (r: any) => r.userId === F.ids.platformAdmin && r.details.route === route,
    );
    assert.equal(audited.length, 1, `${route} audited once`);
    assert.equal(audited[0].details.surface, "raw_revision", route);
    assert.equal(audited[0].details.supportReason, reason, route);
  }
});

test("audit rows: care-team reads and denials carry the actor and never field content", { skip: SKIP }, async () => {
  const viewedBefore = (await auditRows("PROFILE_CARE_TEAM_VIEWED")).length;
  await careTeam(F.t.teacher);
  const viewed = await auditRows("PROFILE_CARE_TEAM_VIEWED");
  assert.equal(viewed.length, viewedBefore + 1);
  const mine = viewed.filter((r: any) => r.userId === F.ids.teacher);
  assert.ok(mine.length > 0, "the viewing teacher is the audit actor");
  const last = mine[mine.length - 1];
  assert.equal(last.resourceId, F.governingId);
  assert.equal(last.details.role, "teacher");
  const serialized = JSON.stringify(last.details);
  for (const content of [BASE_ACCOMMODATION, IEP_ACCOMMODATION, "read_aloud", "Ada", ...PRIVATE_SENTINELS]) {
    assert.equal(serialized.includes(content), false, `audit details carry ${content}`);
  }
  await careTeam(F.t.teacherRevoked);
  const denied = (await auditRows("PROFILE_READ_DENIED")).filter((r: any) => r.details?.code === "policy.denied_status_revoked");
  assert.ok(denied.some((r: any) => r.details.surface === "care_team_view" && r.userId !== null));
});

test("more than ten newer pending rows never hide the governing revision; foreign-tenant rows never leak", { skip: SKIP }, async () => {
  const { learnerAdaptiveProfiles, learnerProfileAcknowledgements } = await import("@aivo/db");
  await db.insert(learnerAdaptiveProfiles).values(
    Array.from({ length: 11 }, (_, i) => ({
      tenantId: F.tenantA,
      learnerId: F.learnerId,
      profileVersion: i + 2,
      enrolledGrade: "7",
      targetCurriculumGrade: "7",
      academicPlacements: { math: { targetGrade: "7", currentInstructionalLevel: "12" } },
      revisionReason: "evidence_synthesis",
      reviewStatus: "pending_review",
    })),
  );
  // Another tenant's rows under the same learner id: a newer APPROVED
  // revision and an acknowledgement pinned to the governing revision id.
  const foreignTenant = randomUUID();
  await db.insert(learnerAdaptiveProfiles).values({
    tenantId: foreignTenant,
    learnerId: F.learnerId,
    profileVersion: 40,
    enrolledGrade: "7",
    targetCurriculumGrade: "7",
    academicPlacements: { math: { targetGrade: "7", currentInstructionalLevel: "11" } },
    revisionReason: "baseline",
    reviewStatus: "approved",
  } as any);
  await db.insert(learnerProfileAcknowledgements).values({
    tenantId: foreignTenant,
    learnerId: F.learnerId,
    profileRevisionId: F.governingId,
    profileVersion: 1,
    actorUserId: randomUUID(),
    actorRole: "parent",
    decision: "approved",
    note: "FOREIGN-TENANT-ACK",
  } as any);

  const team = await careTeam(F.t.teacher);
  assert.equal(team.statusCode, 200, team.body);
  const tb = team.json() as any;
  assert.equal(tb.revisionId, F.governingId);
  assert.equal(tb.profileVersion, 1);
  assert.equal(tb.areas[0].instructionalStart, "6");
  const view = await familyView(F.t.parent);
  const vb = view.json() as any;
  assert.equal(vb.revisionId, F.governingId, "the family view names the same governing revision");
  assert.equal(view.body.includes("FOREIGN-TENANT-ACK"), false, "acknowledgements are tenant-scoped");
  assert.notEqual(vb.guardianAcknowledgement?.decision, "approved");

  // The raw revision reads are tenant-scoped too: the foreign v40 is not in
  // the history, and the dual-read compares the learner's OWN baseline row.
  const history = (await inject("GET", `${base()}/revisions?limit=50`, F.t.parent)).json() as any;
  assert.equal(history.revisions.some((r: any) => r.profileVersion === 40), false, "foreign revision in history");
  assert.equal(history.revisions.length, 12);
  const dual = (await inject("GET", `${base()}/dual-read`, F.t.parent)).json() as any;
  assert.equal(dual.comparable, true);
  assert.equal(dual.baselineRevision.id, F.governingId, "dual-read compares the learner's own baseline");
});

test("raw review surfaces never read or write another tenant's rows: evidence, bundle snapshots, the review POST", { skip: SKIP }, async () => {
  const { users, learners, learnerAdaptiveProfiles, assessmentEvidence, assessmentBundleSnapshots } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // A learner of its own (the review below re-heads its revisions), owned by
  // the fixture parent on the fixture campus.
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: F.tenantA, name: "kid-2", role: "LEARNER", email: `${uniq("kid-2")}@p05.test`, emailVerified: true } as any)
    .returning();
  const [kid] = await db
    .insert(learners)
    .values({ tenantId: F.tenantA, userId: kidUser.id, parentId: F.ids.parent, schoolId: F.schoolA, name: "Grace Hopper", gradeLevel: "5" } as any)
    .returning();
  const foreignTenant = randomUUID();
  const revisionRow = (tenantId: string, profileVersion: number, extra: Record<string, unknown>) => ({
    tenantId,
    learnerId: kid.id,
    profileVersion,
    enrolledGrade: "5",
    targetCurriculumGrade: "5",
    academicPlacements: { math: { targetGrade: "5", currentInstructionalLevel: "4" } },
    revisionReason: "evidence_synthesis",
    ...extra,
  });
  // Another tenant's rows under the SAME learner id.
  const [foreignSnapshot] = await db
    .insert(assessmentBundleSnapshots)
    .values({ tenantId: foreignTenant, learnerId: kid.id, contentHash: `sha256:${"f".repeat(64)}` } as any)
    .returning();
  const [foreignApproved] = await db
    .insert(learnerAdaptiveProfiles)
    .values(revisionRow(foreignTenant, 1, { reviewStatus: "approved" }) as any)
    .returning();
  const [foreignPending] = await db
    .insert(learnerAdaptiveProfiles)
    .values(revisionRow(foreignTenant, 2, { reviewStatus: "pending_review" }) as any)
    .returning();
  await db.insert(assessmentEvidence).values([
    { tenantId: F.tenantA, learnerId: kid.id, contributorRole: "parent", constructId: "reading.fluency", domain: "reading", evidenceKind: "observation", setting: "OWN-EVIDENCE" },
    { tenantId: foreignTenant, learnerId: kid.id, contributorRole: "parent", constructId: "reading.fluency", domain: "reading", evidenceKind: "observation", setting: "FOREIGN-EVIDENCE" },
  ] as any);
  // The learner's own pending revision points at the foreign snapshot id.
  const [ownPending] = await db
    .insert(learnerAdaptiveProfiles)
    .values(revisionRow(F.tenantA, 3, { reviewStatus: "pending_review", bundleSnapshotId: foreignSnapshot.id }) as any)
    .returning();
  const kidBase = `/api/assessments/learner/${kid.id}/profile`;

  const evidence = await inject("GET", `${kidBase}/evidence`, F.t.parent);
  assert.equal(evidence.statusCode, 200, evidence.body);
  assert.deepEqual((evidence.json() as any).evidence.map((r: any) => r.setting), ["OWN-EVIDENCE"], "foreign evidence rows never read");

  const latest = await inject("GET", `${kidBase}/revisions/latest?status=any`, F.t.parent);
  assert.equal(latest.statusCode, 200, latest.body);
  assert.equal((latest.json() as any).revision.id, ownPending.id);
  assert.equal((latest.json() as any).bundleSnapshot, null, "another tenant's snapshot is never attached");

  // The assigned school admin cannot review another tenant's revision filed
  // under the same learner id…
  const foreignReview = await inject("POST", `${kidBase}/revisions/${foreignPending.id}/review`, F.t.schoolAdmin, {
    payload: { action: "approve" },
  });
  assert.equal(foreignReview.statusCode, 404, foreignReview.body);
  // …and approving the learner's own revision supersedes only ITS tenant's
  // approved synthesis head.
  const ownReview = await inject("POST", `${kidBase}/revisions/${ownPending.id}/review`, F.t.schoolAdmin, {
    payload: { action: "approve" },
  });
  assert.equal(ownReview.statusCode, 200, ownReview.body);
  const statusOf = async (id: string) =>
    (await db.select().from(learnerAdaptiveProfiles).where(eq(learnerAdaptiveProfiles.id, id)))[0].reviewStatus;
  assert.equal(await statusOf(foreignPending.id), "pending_review", "foreign revision never reviewed");
  assert.equal(await statusOf(foreignApproved.id), "approved", "foreign approved head never superseded");
  assert.equal(await statusOf(ownPending.id), "approved");
});

test("the professional review POST is school assignment alone: a guardian holding a reviewer role never approves", { skip: SKIP }, async () => {
  const { users, learners, learnerParents, learnerAdaptiveProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // A learner of its own, owned by the fixture parent on the fixture campus
  // (school A), with the fixture co-parent seated as a secondary guardian.
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: F.tenantA, name: "kid-3", role: "LEARNER", email: `${uniq("kid-3")}@p05.test`, emailVerified: true } as any)
    .returning();
  const [kid] = await db
    .insert(learners)
    .values({ tenantId: F.tenantA, userId: kidUser.id, parentId: F.ids.parent, schoolId: F.schoolA, name: "Hedy Lamarr", gradeLevel: "6" } as any)
    .returning();
  await db.insert(learnerParents).values({
    tenantId: F.tenantA,
    learnerId: kid.id,
    userId: F.ids.coParentSeat,
    parentEmail: F.emails.coParentSeat,
    isPrimary: false,
    source: "family_invitation",
    status: "ACCEPTED",
    invitedBy: F.ids.parent,
    acceptedAt: new Date(),
  } as any);
  const [pending] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: F.tenantA,
      learnerId: kid.id,
      profileVersion: 1,
      enrolledGrade: "6",
      targetCurriculumGrade: "6",
      academicPlacements: { math: { targetGrade: "6", currentInstructionalLevel: "5" } },
      revisionReason: "evidence_synthesis",
      reviewStatus: "pending_review",
    } as any)
    .returning();
  const review = (learnerId: string, token: string) =>
    inject("POST", `/api/assessments/learner/${learnerId}/profile/revisions/${pending.id}/review`, token, {
      payload: { action: "approve" },
    });
  const statusOf = async () =>
    (await db.select().from(learnerAdaptiveProfiles).where(eq(learnerAdaptiveProfiles.id, pending.id)))[0];

  // The owner and a co-parent read their child's family view with these very
  // tokens (guardian-first READS, Q18) — but a guardian relationship never
  // stands in for the campus assignment the professional review requires.
  const missing = randomUUID();
  for (const [label, token] of [
    ["owner as school admin (other campus)", F.t.ownerAsSchoolAdmin],
    ["co-parent seat as sped lead (unassigned)", F.t.coParentSeatAsSpedLead],
    ["wrong-school admin", F.t.wrongSchoolAdmin],
    ["unassigned sped lead", F.t.spedLead],
    ["foreign school admin", F.t.foreignSchoolAdmin],
  ] as const) {
    const res = await review(kid.id, token);
    assertDenied(res, "policy.denied_no_grant", `${label} review`);
    // A learner id that names nothing answers byte-identically.
    const none = await review(missing, token);
    assert.equal(none.statusCode, res.statusCode, `${label}: status differs for a missing learner`);
    assert.equal(none.body, res.body, `${label}: body differs for a missing learner`);
    const row = await statusOf();
    assert.equal(row.reviewStatus, "pending_review", `${label} changed the revision`);
    assert.equal(row.reviewedBy, null, `${label} recorded as reviewer`);
  }
  // Each refusal is audited as a refused REVIEW, with the actor.
  const denied = (await auditRows("PROFILE_READ_DENIED", kid.id)).filter((r: any) => r.details?.operation === "review");
  assert.ok(denied.some((r: any) => r.userId === F.ids.parent), "the owner's refused review is audited");
  assert.ok(denied.some((r: any) => r.userId === F.ids.coParentSeat), "the co-parent's refused review is audited");

  // The reviewer assigned to the learner's campus still approves.
  const assigned = await review(kid.id, F.t.schoolAdmin);
  assert.equal(assigned.statusCode, 200, assigned.body);
  const approved = await statusOf();
  assert.equal(approved.reviewStatus, "approved");
  assert.equal(approved.reviewedBy, F.ids.schoolAdmin);

  // An unreadable learner store is the 503, never a policy 403 or a 500.
  const Fastify = (await import("fastify")).default;
  const { registerLearnerAdaptiveProfileRoutes } = await import("../src/routes/learner-adaptive-profile.js");
  const unreadable = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "select") return () => { throw new Error("connection terminated"); };
      return Reflect.get(target, prop, receiver);
    },
  });
  const failing = Fastify({ logger: false });
  (failing as any).db = unreadable;
  await registerLearnerAdaptiveProfileRoutes(failing);
  await failing.ready();
  try {
    const res = await failing.inject({
      method: "POST",
      url: `/api/assessments/learner/${kid.id}/profile/revisions/${pending.id}/review`,
      headers: { authorization: `Bearer ${F.t.schoolAdmin}` },
      payload: { action: "reject" },
    });
    assert.equal(res.statusCode, 503, res.body);
    assert.deepEqual(res.json(), { error: "authorization_unavailable", code: "authorization_unavailable", retryable: true });
  } finally {
    await failing.close();
  }
});

test("writes answer a missing learner exactly like an unauthorized one: synthesis and baseline start / respond / finalize", { skip: SKIP }, async () => {
  const missing = randomUUID();
  const flagBefore = process.env.AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS;
  process.env.AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS = "true";
  try {
    const writes = (id: string): Array<[string, string, unknown]> => [
      ["synthesize", `/api/assessments/learner/${id}/profile/synthesize`, {}],
      ["baseline start", `/api/baseline/${id}/start`, { gradeBand: "7" }],
      ["baseline respond", `/api/baseline/${id}/respond`, { sessionId: randomUUID(), servedActivityId: "activity-1", response: "A" }],
      ["baseline finalize", `/api/baseline/${id}/finalize`, { sessionId: randomUUID() }],
    ];
    const real = writes(F.learnerId);
    const fake = writes(missing);
    for (const [who, token] of [
      ["unrelated teacher", F.t.unrelatedTeacher],
      ["foreign parent", F.t.foreignParent],
      ["wrong-school admin", F.t.wrongSchoolAdmin],
    ] as const) {
      for (let i = 0; i < real.length; i += 1) {
        const [surface, url, payload] = real[i];
        const a = await inject("POST", url, token, { payload });
        const b = await inject("POST", fake[i][1], token, { payload: fake[i][2] });
        assert.equal(a.statusCode, 403, `${who} ${surface}: ${a.body}`);
        assert.equal(b.statusCode, a.statusCode, `${who} ${surface}: status differs for a missing learner (${b.body})`);
        assert.equal(b.body, a.body, `${who} ${surface}: body differs for a missing learner`);
      }
    }
    // Platform support may reach any learner, so it alone is told one is missing.
    const support = await inject("POST", `/api/baseline/${missing}/start`, F.t.platformAdmin, { payload: { gradeBand: "7" } });
    assert.equal(support.statusCode, 404, support.body);
  } finally {
    if (flagBefore === undefined) delete process.env.AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS;
    else process.env.AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS = flagBefore;
  }
});

test("a policy lookup failure is 503 authorization_unavailable, never an allow or a 500", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { registerFamilyLearningProfileRoutes } = await import("../src/routes/family-learning-profile.js");
  const { registerCareTeamLearningProfileRoutes } = await import("../src/routes/care-team-learning-profile.js");
  const { registerLearnerAdaptiveProfileRoutes } = await import("../src/routes/learner-adaptive-profile.js");
  // The learner row still loads; every policy read (a tenant-context
  // transaction) fails — the engine's lookups throw.
  const broken = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "transaction") return async () => { throw new Error("connection terminated"); };
      return Reflect.get(target, prop, receiver);
    },
  });
  const failing = Fastify({ logger: false });
  (failing as any).db = broken;
  await registerFamilyLearningProfileRoutes(failing);
  await registerCareTeamLearningProfileRoutes(failing);
  await registerLearnerAdaptiveProfileRoutes(failing);
  await failing.ready();
  try {
    const go = (url: string, token: string) =>
      failing.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    for (const [label, url, token] of [
      ["care-team view", `${base()}/care-team-view`, F.t.teacher],
      ["family view (co-parent)", `${base()}/family-view`, F.t.coParentSeat],
      ["raw revision (co-parent)", `${base()}/revisions/latest?status=any`, F.t.coParentSeat],
    ] as const) {
      const res = await go(url, token);
      assert.equal(res.statusCode, 503, `${label}: ${res.body}`);
      assert.deepEqual(res.json(), { error: "authorization_unavailable", code: "authorization_unavailable", retryable: true }, label);
    }
    const ack = await failing.inject({
      method: "POST",
      url: `${base()}/revisions/${F.governingId}/acknowledge`,
      headers: { authorization: `Bearer ${F.t.coParentSeat}` },
      payload: { decision: "approved" },
    });
    assert.equal(ack.statusCode, 503, ack.body);
  } finally {
    await failing.close();
  }
});

test("baseline writes: a policy lookup failure is 503 authorization_unavailable, never a policy 403", { skip: SKIP }, async () => {
  const { buildApp } = await import("../src/index.js");
  // The learner row still loads; every policy read (a tenant-context
  // transaction) fails — whether the engine throws (guardian seat, teacher
  // link) or reports it as a reason (the progress read).
  const broken = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "transaction") return async () => { throw new Error("connection terminated"); };
      return Reflect.get(target, prop, receiver);
    },
  });
  const failing = await buildApp(broken);
  await failing.ready();
  try {
    for (const [label, token] of [
      ["teacher (resolver throws)", F.t.teacher],
      ["co-parent seat (resolver throws)", F.t.coParentSeat],
      ["caregiver (engine reports unavailable)", F.t.caregiverFull],
      ["caseload therapist (engine reports unavailable)", F.t.caseloadTherapist],
    ] as const) {
      const res = await failing.inject({
        method: "POST",
        url: `/api/baseline/${F.learnerId}/start`,
        headers: { authorization: `Bearer ${token}` },
        payload: { gradeBand: "7" },
      });
      assert.equal(res.statusCode, 503, `${label}: ${res.body}`);
      assert.deepEqual(res.json(), { error: "authorization_unavailable", code: "authorization_unavailable", retryable: true }, label);
    }
  } finally {
    await failing.close();
  }
});

test("baseline writes: no professional drives a baseline, revoked or live; the learner and a guardian seat do", { skip: SKIP }, async () => {
  const start = (token: string) => inject("POST", `/api/baseline/${F.learnerId}/start`, token, { payload: { gradeBand: "7" } });
  for (const [label, token] of [
    ["revoked teacher", F.t.teacherRevoked],
    ["expired caregiver", F.t.caregiverExpired],
    ["unrelated teacher", F.t.unrelatedTeacher],
    ["wrong-school admin", F.t.wrongSchoolAdmin],
  ] as const) {
    const res = await start(token);
    assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
    assert.deepEqual(res.json(), { error: "Access denied" }, label);
  }
  const learnerRun = await start(F.t.learner);
  assert.equal(learnerRun.statusCode, 200, learnerRun.body);
  const learnerBody = learnerRun.json() as any;
  assert.ok(learnerBody.sessionId, "the learner's own run starts");
  assert.deepEqual(learnerBody.authority, { capability: "learner_self", performance: "learner_session" });
  // A teacher with a LIVE link sees the learner but holds no run capability:
  // a roster link is not permission to be measured in the learner's place
  // (lib/baseline-run-authority.ts). They are an input-only contributor and
  // are told so — before this they resumed the learner's run and could
  // submit scored answers for it.
  const teacherRun = await start(F.t.teacher);
  assert.equal(teacherRun.statusCode, 403, teacherRun.body);
  assert.deepEqual(teacherRun.json(), {
    error: "assessment_capability_denied",
    code: "assessment_capability_denied",
    reason: "input_only_contributor",
    permitted: ["adult_instrument"],
    retryable: false,
  });
  // A guardian seat resumes the SAME run, as a facilitator.
  const coParentRun = await start(F.t.coParentSeat);
  assert.equal(coParentRun.statusCode, 200, coParentRun.body);
  const coParentBody = coParentRun.json() as any;
  assert.equal(coParentBody.sessionId, learnerBody.sessionId, "the one unfinished run");
  assert.deepEqual(coParentBody.authority, { capability: "guardian_facilitator", performance: "adult_mediated" });
});
