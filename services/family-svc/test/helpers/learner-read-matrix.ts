/**
 * Audit A01 / slice C01 — shared scenario matrix for the family learner READS.
 *
 * Seeds ONE learner and every principal the audit asked about, then drives the
 * MOUNTED handlers (reports-recs, engagement, iep, recommendations, rewards,
 * observations) with real JWTs and asserts, per endpoint and per action:
 *
 *   - denied principals get the uniform 403 body — the stable policy reason
 *     code and nothing else: no learner field, no functioning level, no IEP
 *     flag, and the SAME body a non-existent learner id produces (no
 *     existence clue);
 *   - allowed principals get the MINIMUM payload their action covers, and the
 *     policy-gated extras (functioning level, IEP existence, therapy
 *     existence, iep-kind activity rows) only with the corresponding policy.
 *
 * Used by two suites: learner-read-policy-routes.test.ts (owner connection)
 * and learner-read-policy-rls-role.test.ts (routes on the RLS-enforced
 * app_runtime role — fixtures are still seeded on the owner connection).
 */
import assert from "node:assert/strict";

export interface Principal {
  /** Human label for assertion messages. */
  label: string;
  token: string;
}

export interface MatrixFixture {
  tenantA: string;
  tenantB: string;
  learnerId: string;
  parentId: string;
  /** learners.user_id of the learner (LEARNER tokens mint sub = this id). */
  learnerUserId: string;
  /** An ACTIVE holiday-learning plan of the learner (C01 fix round 5, F1: routes/holiday-plans.ts reads). */
  holidayPlanId: string;
  principals: {
    parent: Principal;
    self: Principal;
    /** ACCEPTED canonical grant, ZERO permission rows. */
    zeroGrant: Principal;
    /** ACCEPTED canonical grant, academic permissions, expires_at in the past. */
    expiredGrant: Principal;
    /** caregiver.academic_only preset (no profile.view / schedule / clinical). */
    academicGrant: Principal;
    /** caregiver.schedule_and_transport preset (no progress / goals / reports). */
    scheduleGrant: Principal;
    /** carries caregiver.support_plan.view WITHOUT the clinical category row. */
    keyWithoutCategory: Principal;
    /** REVOKED canonical grant (with permissions) + ACCEPTED legacy learner_caregivers link. */
    revokedWithLegacy: Principal;
    /** legacy learner_caregivers link whose status is REVOKED (removed from the team). */
    removedLegacy: Principal;
    /** same tenant, no relationship at all. */
    stranger: Principal;
    /** caregiver.full_support preset with clinical categories. */
    fullSupport: Principal;
    /** tenant-B user, ACCEPTED legacy caregiver link (genuine cross-tenant invitation). */
    crossTenant: Principal;
    /** ACCEPTED legacy learner_therapists link, parent-invited (catalogue defaults). */
    parentInvitedTherapist: Principal;
    /** ACCEPTED learner_teachers link. */
    teacher: Principal;
    /** active district caseload_assignments row. */
    caseloadTherapist: Principal;
    /** ACCEPTED learner_teachers link + REVOKED canonical parent_invited_teacher grant (C01 fix 1, F1). */
    teacherRevoked: Principal;
    /** ACCEPTED learner_teachers link + ACCEPTED canonical teacher grant whose expires_at has passed. */
    teacherExpired: Principal;
    /** ACCEPTED learner_teachers link + SUSPENDED canonical teacher grant. */
    teacherSuspended: Principal;
    /** co-parent: ACCEPTED canonical `guardian` grant (C01 fix 1, F7). */
    coParentGrant: Principal;
    /** co-parent: ACCEPTED learner_parents seat bound to the user (spec §19). */
    coParentSeat: Principal;
    /** co-parent whose guardian grant the parent REVOKED while a stale ACTIVE seat remains (conflict → closed). */
    coParentRevoked: Principal;
    /** ACCEPTED learner_therapists link + canonical parent_invited_therapist grant (catalogue defaults) whose expires_at has passed (C01 fix 2, F2). */
    therapistExpired: Principal;
    /** ACCEPTED learner_therapists link + REVOKED canonical parent_invited_therapist grant (conflicting stores). */
    therapistRevoked: Principal;
    /** ACCEPTED learner_therapists link + ACCEPTED canonical parent_invited_therapist grant with ZERO permission rows. */
    therapistZeroGrant: Principal;
  };
}

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${process.pid}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/**
 * Seed the whole matrix on the OWNER connection (bypasses RLS, exactly like
 * the production migration/seed role). Returns ids + minted tokens.
 */
export async function seedMatrix(db: any): Promise<MatrixFixture> {
  const {
    tenants,
    users,
    learners,
    learnerAccessGrants,
    accessGrantPermissions,
    learnerCaregivers,
    learnerTherapists,
    learnerTeachers,
    learnerParents,
    learnerPlanAssignments,
    caseloadAssignments,
    brainStates,
    iepGoals,
    therapyGoals,
    learnerMilestones,
    lessonSessions,
    learnerStreaks,
    holidayLearningPlans,
    holidayLearningPlanItems,
  } = await import("@aivo/db");
  const { permissionsForPreset, getLearnerPermission, defaultPermissionsForRelationship } = await import("@aivo/security");

  const [tA] = await db.insert(tenants).values({ name: uniq("c01-a"), type: "B2C_FAMILY" } as any).returning();
  const [tB] = await db.insert(tenants).values({ name: uniq("c01-b"), type: "B2C_FAMILY" } as any).returning();

  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    return u as { id: string; email: string };
  };

  const parent = await mkUser(tA.id, "PARENT", "c01-parent");
  const learnerUser = await mkUser(tA.id, "LEARNER", "c01-kid");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tA.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Policy Kid (3-5)",
      gradeLevel: "4",
      functioningLevel: "SUPPORTED",
      dateOfBirth: "2016-01-15",
    } as any)
    .returning();

  await db.insert(learnerPlanAssignments).values({
    tenantId: tA.id,
    learnerId: learner.id,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: "2026-11-21.1",
    status: "active",
    sponsorshipType: "consumer",
  } as any);

  // Data domains so every report/activity/session entry has a real row.
  await db.insert(brainStates).values({ tenantId: tA.id, learnerId: learner.id } as any);
  await db.insert(iepGoals).values({ learnerId: learner.id, goalText: "Read grade-level text", domain: "Reading" } as any);
  await db.insert(therapyGoals).values({ tenantId: tA.id, learnerId: learner.id, goalText: "Articulation /r/", domain: "speech" } as any);
  await db.insert(learnerMilestones).values({ learnerId: learner.id, type: "lesson", title: "Finished a math lesson" } as any);
  await db.insert(learnerMilestones).values({ learnerId: learner.id, type: "iep", title: "IEP goal progressed" } as any);
  await db.insert(lessonSessions).values({
    tenantId: tA.id,
    learnerId: learner.id,
    tutorSku: "ADDON_TUTOR_MATH",
    subject: "Mathematics",
    startedAt: new Date(),
  } as any);
  await db.insert(learnerStreaks).values({ learnerId: learner.id, currentStreak: 3 } as any);
  // The learner's private holiday-learning plan (C01 fix round 5, F1): dates,
  // subject, minutes and rationale — a schedule / assignments / dashboard read.
  const [holidayPlan] = await db
    .insert(holidayLearningPlans)
    .values({
      tenantId: tA.id,
      learnerId: learner.id,
      status: "ACTIVE",
      startDate: "2026-12-21",
      endDate: "2026-12-31",
      timezone: "America/Chicago",
      totalMinutes: 30,
      rationale: "Winter break reading momentum for Policy Kid",
      sourceSnapshot: {},
    } as any)
    .returning({ id: holidayLearningPlans.id });
  await db.insert(holidayLearningPlanItems).values({
    planId: holidayPlan.id,
    plannedDate: "2026-12-22",
    orderIndex: 0,
    subject: "Reading",
    activityType: "practice",
    minutes: 30,
    rationale: "Decoding practice on grade-level text",
    status: "planned",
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
  /** Preset keys, carrying the catalogue's sensitive category on each key. */
  const preset = (key: Parameters<typeof permissionsForPreset>[0]) =>
    permissionsForPreset(key).map((k) => ({ key: k, category: getLearnerPermission(k)?.sensitive ?? null }));
  const academicKeys = preset("caregiver.academic_only");
  assert.ok(academicKeys.some((p) => p.key === "caregiver.reports.view"), "fixture sanity: academic preset carries reports.view");
  assert.ok(!academicKeys.some((p) => p.category), "fixture sanity: academic preset carries NO sensitive category");

  const cg = async (name: string) => mkUser(tA.id, "CAREGIVER", name);
  const legacyCaregiver = async (u: { id: string; email: string }, status: string) => {
    await db.insert(learnerCaregivers).values({
      tenantId: tA.id,
      learnerId: learner.id,
      caregiverEmail: u.email,
      caregiverUserId: u.id,
      invitedBy: parent.id,
      status,
      acceptedAt: status === "ACCEPTED" ? new Date() : null,
    } as any);
  };

  const zero = await cg("c01-zero");
  await grantWith({ userId: zero.id, relationship: "caregiver", permissions: [] });

  const expired = await cg("c01-expired");
  await grantWith({ userId: expired.id, relationship: "caregiver", expiresAt: new Date(Date.now() - 60_000), permissions: academicKeys });

  const academic = await cg("c01-academic");
  await grantWith({ userId: academic.id, relationship: "caregiver", permissions: academicKeys });

  const schedule = await cg("c01-schedule");
  await grantWith({ userId: schedule.id, relationship: "caregiver", permissions: preset("caregiver.schedule_and_transport") });

  const keyNoCat = await cg("c01-keynocat");
  await grantWith({
    userId: keyNoCat.id,
    relationship: "caregiver",
    permissions: [
      { key: "caregiver.dashboard.view" },
      { key: "caregiver.progress.view" },
      { key: "caregiver.support_plan.view", category: null }, // clinical key WITHOUT the category
    ],
  });

  const revoked = await cg("c01-revoked");
  await grantWith({ userId: revoked.id, relationship: "caregiver", status: "REVOKED", permissions: preset("caregiver.full_support") });
  await legacyCaregiver(revoked, "ACCEPTED"); // conflicting stale legacy link

  const removed = await cg("c01-removed");
  await legacyCaregiver(removed, "REVOKED");

  const stranger = await cg("c01-stranger");

  const full = await cg("c01-full");
  await grantWith({ userId: full.id, relationship: "caregiver", permissions: preset("caregiver.full_support") });

  const cross = await mkUser(tB.id, "CAREGIVER", "c01-cross");
  await legacyCaregiver(cross, "ACCEPTED");

  const therapist = await mkUser(tA.id, "THERAPIST", "c01-therapist");
  await db.insert(learnerTherapists).values({
    tenantId: tA.id,
    learnerId: learner.id,
    therapistEmail: therapist.email,
    therapistUserId: therapist.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);

  const teacher = await mkUser(tA.id, "TEACHER", "c01-teacher");
  await db.insert(learnerTeachers).values({
    tenantId: tA.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);

  // Teacher tombstones: a stale ACCEPTED legacy link beside an ENDED / PAUSED
  // canonical teacher grant (the state the parent's revoke / suspend leaves).
  const teacherWith = async (name: string, grant: { status: string; expiresAt?: Date | null }) => {
    const u = await mkUser(tA.id, "TEACHER", name);
    await db.insert(learnerTeachers).values({
      tenantId: tA.id,
      learnerId: learner.id,
      teacherEmail: u.email,
      teacherUserId: u.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
    await grantWith({ userId: u.id, relationship: "parent_invited_teacher", status: grant.status, expiresAt: grant.expiresAt ?? null, permissions: [] });
    return u;
  };
  const teacherRevoked = await teacherWith("c01-teacher-revoked", { status: "REVOKED" });
  const teacherExpired = await teacherWith("c01-teacher-expired", { status: "ACCEPTED", expiresAt: new Date(Date.now() - 60_000) });
  const teacherSuspended = await teacherWith("c01-teacher-suspended", { status: "SUSPENDED" });

  // Co-parents: the canonical `guardian` grant, the canonical parent seat,
  // and a conflicting pair (revoked grant + stale ACTIVE seat).
  const coParentGrant = await mkUser(tA.id, "PARENT", "c01-coparent-grant");
  await grantWith({ userId: coParentGrant.id, relationship: "guardian", permissions: [] });
  const seatFor = async (u: { id: string; email: string }, status: string) => {
    await db.insert(learnerParents).values({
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
  };
  const coParentSeat = await mkUser(tA.id, "PARENT", "c01-coparent-seat");
  await seatFor(coParentSeat, "ACCEPTED");
  const coParentRevoked = await mkUser(tA.id, "PARENT", "c01-coparent-revoked");
  await grantWith({ userId: coParentRevoked.id, relationship: "guardian", status: "REVOKED", permissions: [] });
  await seatFor(coParentRevoked, "ACTIVE");

  // Therapist tombstones (C01 fix 2, F2): a stale ACCEPTED legacy link beside
  // a canonical parent_invited_therapist grant that carries the catalogue
  // defaults and is time-expired / REVOKED — and a zero-permission ACCEPTED
  // canonical grant that covers (and so empties) the legacy relationship.
  const therapistWith = async (name: string, grant: { status: string; expiresAt?: Date | null; permissions: { key: string; category?: string | null }[] }) => {
    const u = await mkUser(tA.id, "THERAPIST", name);
    await db.insert(learnerTherapists).values({
      tenantId: tA.id,
      learnerId: learner.id,
      therapistEmail: u.email,
      therapistUserId: u.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
    await grantWith({ userId: u.id, relationship: "parent_invited_therapist", status: grant.status, expiresAt: grant.expiresAt ?? null, permissions: grant.permissions });
    return u;
  };
  const therapistDefaults = defaultPermissionsForRelationship("parent_invited_therapist").map((k) => ({ key: k, category: getLearnerPermission(k)?.sensitive ?? null }));
  const therapistExpired = await therapistWith("c01-therapist-expired", { status: "ACCEPTED", expiresAt: new Date(Date.now() - 60_000), permissions: therapistDefaults });
  const therapistRevoked = await therapistWith("c01-therapist-revoked", { status: "REVOKED", permissions: therapistDefaults });
  const therapistZero = await therapistWith("c01-therapist-zero", { status: "ACCEPTED", permissions: [] });

  const caseload = await mkUser(tA.id, "THERAPIST", "c01-caseload");
  await db.insert(caseloadAssignments).values({
    tenantId: tA.id,
    therapistUserId: caseload.id,
    learnerId: learner.id,
    organizationId: tA.id,
    status: "active",
    assignedBy: parent.id,
  } as any);

  const P = async (label: string, claims: Record<string, unknown>): Promise<Principal> => ({ label, token: await tokenFor(claims) });
  const cgClaims = (u: { id: string; email: string }, tenantId = tA.id) => ({ sub: u.id, tenantId, role: "CAREGIVER", email: u.email });

  return {
    tenantA: tA.id,
    tenantB: tB.id,
    learnerId: learner.id,
    parentId: parent.id,
    learnerUserId: learnerUser.id,
    holidayPlanId: String(holidayPlan.id),
    principals: {
      parent: await P("parent-owner", { sub: parent.id, tenantId: tA.id, role: "PARENT", email: parent.email }),
      self: await P("learner-self", { sub: learnerUser.id, tenantId: tA.id, role: "LEARNER", learnerId: learner.id }),
      zeroGrant: await P("zero-permission ACCEPTED grant", cgClaims(zero)),
      expiredGrant: await P("expired ACCEPTED grant", cgClaims(expired)),
      academicGrant: await P("academic-only grant", cgClaims(academic)),
      scheduleGrant: await P("schedule-only grant", cgClaims(schedule)),
      keyWithoutCategory: await P("clinical key without category", cgClaims(keyNoCat)),
      revokedWithLegacy: await P("revoked canonical grant + legacy link", cgClaims(revoked)),
      removedLegacy: await P("removed legacy link", cgClaims(removed)),
      stranger: await P("same-tenant stranger", cgClaims(stranger)),
      fullSupport: await P("full-support clinical grant", cgClaims(full)),
      crossTenant: await P("cross-tenant legacy caregiver", cgClaims(cross, tB.id)),
      parentInvitedTherapist: await P("parent-invited therapist (legacy link)", {
        sub: therapist.id, tenantId: tA.id, role: "THERAPIST", email: therapist.email,
      }),
      teacher: await P("accepted teacher link", { sub: teacher.id, tenantId: tA.id, role: "TEACHER", email: teacher.email }),
      caseloadTherapist: await P("district caseload therapist", {
        sub: caseload.id, tenantId: tA.id, role: "THERAPIST", email: caseload.email,
      }),
      teacherRevoked: await P("revoked canonical teacher grant + legacy link", { sub: teacherRevoked.id, tenantId: tA.id, role: "TEACHER", email: teacherRevoked.email }),
      teacherExpired: await P("expired canonical teacher grant + legacy link", { sub: teacherExpired.id, tenantId: tA.id, role: "TEACHER", email: teacherExpired.email }),
      teacherSuspended: await P("suspended canonical teacher grant + legacy link", { sub: teacherSuspended.id, tenantId: tA.id, role: "TEACHER", email: teacherSuspended.email }),
      coParentGrant: await P("co-parent (guardian grant)", { sub: coParentGrant.id, tenantId: tA.id, role: "PARENT", email: coParentGrant.email }),
      coParentSeat: await P("co-parent (learner_parents seat)", { sub: coParentSeat.id, tenantId: tA.id, role: "PARENT", email: coParentSeat.email }),
      coParentRevoked: await P("co-parent (revoked grant + stale seat)", { sub: coParentRevoked.id, tenantId: tA.id, role: "PARENT", email: coParentRevoked.email }),
      therapistExpired: await P("expired canonical therapist grant + legacy link", { sub: therapistExpired.id, tenantId: tA.id, role: "THERAPIST", email: therapistExpired.email }),
      therapistRevoked: await P("revoked canonical therapist grant + legacy link", { sub: therapistRevoked.id, tenantId: tA.id, role: "THERAPIST", email: therapistRevoked.email }),
      therapistZeroGrant: await P("zero-permission canonical therapist grant + legacy link", { sub: therapistZero.id, tenantId: tA.id, role: "THERAPIST", email: therapistZero.email }),
    },
  };
}

/** Mount every route module the matrix drives on a Fastify app bound to `db`. */
export async function mountReadRoutes(db: any): Promise<any> {
  const Fastify = (await import("fastify")).default;
  const { registerReportsRecsRoutes } = await import("../../src/routes/reports-recs.js");
  const { registerEngagementRoutes } = await import("../../src/routes/engagement.js");
  const { registerIepRoutes } = await import("../../src/routes/iep.js");
  const { registerRecommendationRoutes } = await import("../../src/routes/recommendations.js");
  const { registerRewardsRoutes } = await import("../../src/routes/rewards.js");
  const { registerObservationRoutes } = await import("../../src/routes/observations.js");
  const { registerFamilyGoalsRoutes } = await import("../../src/routes/family-goals.js");
  const { registerTherapistRoutes } = await import("../../src/routes/therapist.js");
  const { registerTeacherRoutes } = await import("../../src/routes/teacher.js");
  // C01 fix round 3: the role-scoped brain reads, connected-learners and the
  // unified teacher roster (collaboration.ts) plus the teacher curriculum /
  // weekly-plan learner lists are part of the matrix.
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } = await import("../../src/routes/collaboration.js");
  const { registerCurriculumWorkspaceRoutes } = await import("../../src/routes/curriculum-workspace.js");
  const { registerWeeklyPlanRoutes } = await import("../../src/routes/weekly-plans.js");
  // C01 fix round 5 (F1): the holiday-learning plan reads (list / detail /
  // eligibility) are part of the matrix. The routes are flag-gated.
  process.env.AIVO_FEATURE_HOLIDAY_PLANS ??= "true";
  const { registerHolidayPlanRoutes } = await import("../../src/routes/holiday-plans.js");
  resetInviteRateLimitsForTest();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerHolidayPlanRoutes(app);
  await registerReportsRecsRoutes(app);
  await registerEngagementRoutes(app);
  await registerIepRoutes(app);
  await registerRecommendationRoutes(app);
  await registerRewardsRoutes(app);
  await registerObservationRoutes(app);
  await registerFamilyGoalsRoutes(app);
  await registerTherapistRoutes(app);
  await registerTeacherRoutes(app);
  await registerCollaborationRoutes(app);
  await registerCurriculumWorkspaceRoutes(app);
  await registerWeeklyPlanRoutes(app);
  await app.ready();
  return app;
}

export async function get(app: any, path: string, token: string) {
  return app.inject({ method: "GET", url: path, headers: { authorization: `Bearer ${token}` } });
}

const SENSITIVE_KEYS = ["firstName", "lastName", "functioningLevel", "hasIep", "gradeBand", "age", "streakDays", "guardianIds", "name", "learnerId", "goals", "accommodations"];

/** A denial is 403 + { error, code } — nothing about the learner. */
export function assertDenied(res: any, expectedCode: string | RegExp, label: string) {
  assert.equal(res.statusCode, 403, `${label}: expected 403, got ${res.statusCode}: ${res.body}`);
  const body = res.json();
  assert.deepEqual(Object.keys(body).sort(), ["code", "error"], `${label}: denial body must carry only error+code (${res.body})`);
  assert.equal(body.error, "Access denied");
  if (typeof expectedCode === "string") assert.equal(body.code, expectedCode, `${label}: reason code`);
  else assert.match(body.code, expectedCode, `${label}: reason code`);
  for (const k of SENSITIVE_KEYS) assert.ok(!(k in body), `${label}: denial must not carry ${k}`);
}

export const DENIED_ANY = /^(policy\.denied_[a-z_]+|no_relationship|authorization_unavailable)$/;

/**
 * The matrix. `label` prefixes every assertion so a failure names the
 * connection (owner vs app_runtime) it happened on.
 */
export async function runReadMatrix(app: any, fx: MatrixFixture, label: string) {
  const L = fx.learnerId;
  const p = fx.principals;
  const paths = {
    reports: `/api/family/learners/${L}/reports`,
    sessions: `/api/family/learners/${L}/sessions`,
    detail: `/api/family/learners/${L}/detail`,
    activity: `/api/family/learners/${L}/activity`,
    brain: `/api/family/learners/${L}/brain`,
    engagement: `/api/family/learners/${L}/engagement`,
    iepProfile: `/api/family/iep/${L}/profile`,
    iepProgress: `/api/family/iep/${L}/progress`,
    recommendations: `/api/family/recommendations/${L}`,
    rewards: `/api/family/learners/${L}/rewards`,
    observations: `/api/family/observations?learnerId=${L}`,
    therapistGoals: `/api/family/therapist/goals/${L}`,
    // C01 fix round 3 (F1/F2): the role-scoped brain reads in collaboration.ts.
    brainTeacher: `/api/family/collaboration/${L}/brain/teacher`,
    brainCaregiver: `/api/family/collaboration/${L}/brain/caregiver`,
    brainTherapist: `/api/family/collaboration/${L}/brain/therapist`,
    // C01 fix round 5 (F1): the holiday-learning plan reads (holiday-plans.ts
    // readContext) — previously a CAREGIVER role claim alone.
    holidayPlans: `/api/family/learners/${L}/holiday-plans`,
    holidayPlan: `/api/family/learners/${L}/holiday-plans/${fx.holidayPlanId}`,
    holidayEligibility: `/api/family/learners/${L}/holiday-plans/eligibility`,
  };
  const ALL_PATHS = Object.values(paths);
  /**
   * The reads that never consult the teacher relationship (allowTeacher:
   * false): the clinical brain profiles and the holiday-plan reads (whose
   * documented reader set is caregivers / PLATFORM_ADMIN besides the family).
   */
  const CLINICAL_ONLY = [paths.brain, paths.brainTherapist, paths.holidayPlans, paths.holidayPlan, paths.holidayEligibility];
  const HOLIDAY_PATHS = [paths.holidayPlans, paths.holidayPlan, paths.holidayEligibility];
  const PLAN_STRINGS = ["Winter break", "Decoding practice", "Reading", "2026-12-21", "readOnly", "plans"];
  const connectedLearners = "/api/family/collaboration/connected-learners";
  // Roster-scoped teacher report (C01 fix 1, F2) — on the RLS role teacher.ts
  // reads `learners` unscoped, so the roster is empty there and the route fails
  // closed for EVERY principal (a pre-existing teacher.ts runtime-role
  // limitation, reported); the exact reason code is asserted on the owner
  // connection only.
  const teacherReport = `/api/family/teacher/reports/${L}/data`;
  const onOwner = label === "owner";
  /** The "across all my learners" lists: 200 with the learner's goals filtered by the decision. */
  const listed = async (path: string, token: string) => {
    const res = await get(app, path, token);
    assert.equal(res.statusCode, 200, `${label}: ${path}: ${res.body}`);
    return (res.json().goals as Array<{ learnerId: string }>).filter((g) => g.learnerId === L);
  };
  const assertListsNothing = async (principal: Principal) => {
    assert.deepEqual(await listed("/api/family/iep-goals", principal.token), [], `${label}/${principal.label}: must not list the IEP goal`);
    assert.deepEqual(await listed("/api/family/therapy-goals", principal.token), [], `${label}/${principal.label}: must not list the therapy goal`);
  };
  /** The teacher roster and therapist caseload LIST surfaces (C01 fix 2, F1/F2). */
  const rosterLists = [
    "/api/family/teacher/students",
    "/api/family/teacher/reports",
    "/api/family/teacher/gradebook",
    "/api/family/teacher/calendar",
  ];
  const caseloadLists = [
    "/api/family/therapist/caseload",
    "/api/family/therapist/today",
    "/api/family/therapist/sessions",
    "/api/family/therapist/reports",
  ];
  /**
   * C01 fix round 3 (F3/F5): the TEACHER-role list surfaces — the unified
   * roster (web teacher-students screen), the curriculum assignment targets
   * and the weekly-plan learning contexts. Role-gated, so only driven for
   * teacher principals.
   */
  const teacherOnlyLists = [
    "/api/teacher/roster",
    "/api/teacher/curriculum/assignable-learners",
    "/api/teacher/learning-contexts",
  ];
  /**
   * The learner appears NOWHERE in any list body this principal receives
   * (every list answers 200 — a closed relationship is an empty list, never a
   * leak), the session-note list refuses the learner filter, and the KPI /
   * count surfaces derive from the same (empty) set.
   */
  const assertNotOnAnyList = async (principal: Principal, opts: { teacher?: boolean } = {}) => {
    const lists = [...rosterLists, ...caseloadLists, connectedLearners, ...(opts.teacher ? teacherOnlyLists : [])];
    for (const path of lists) {
      const res = await get(app, path, principal.token);
      assert.equal(res.statusCode, 200, `${label}/${principal.label} on ${path}: ${res.body}`);
      assert.ok(!String(res.body).includes(L), `${label}/${principal.label} on ${path}: an ended / empty relationship still lists the learner: ${res.body.slice(0, 300)}`);
      assert.ok(!String(res.body).includes("Policy Kid"), `${label}/${principal.label} on ${path}: leaks the learner's name`);
      assert.ok(!String(res.body).includes("SUPPORTED"), `${label}/${principal.label} on ${path}: leaks the functioning level`);
    }
    const notes = await get(app, `/api/family/therapist/session-notes?learnerId=${L}`, principal.token);
    assert.equal(notes.statusCode, 403, `${label}/${principal.label}: session-notes must refuse a learner off the caseload (${notes.body})`);
    const due = await get(app, "/api/family/therapist/notes-due-count", principal.token);
    assert.equal(due.statusCode, 200, due.body);
    assert.equal(due.json().count, 0, `${label}/${principal.label}: notes-due-count derives from an empty caseload`);
    const kpis = await get(app, "/api/family/teacher/kpis", principal.token);
    assert.equal(kpis.statusCode, 200, kpis.body);
    assert.equal(kpis.json().find((k: any) => k.label === "Students")?.value, "0", `${label}/${principal.label}: teacher KPIs count no student`);
  };

  // ── 1. Fail-closed principals: every mounted read denies with the reason code
  const closed: Array<[Principal, string]> = [
    [p.zeroGrant, "policy.denied_no_grant"],
    [p.expiredGrant, "policy.denied_status_expired"],
    [p.revokedWithLegacy, "policy.denied_status_revoked"],
    [p.removedLegacy, "policy.denied_no_grant"],
    [p.stranger, "policy.denied_no_grant"],
  ];
  for (const [principal, code] of closed) {
    for (const path of ALL_PATHS) {
      // C01 fix 2 (F3): EVERY mounted read — including the routes that used
      // the Boolean helper (iep / recommendations / rewards / observations /
      // engagement) — answers the ONE structured body with the policy reason.
      assertDenied(await get(app, path, principal.token), code, `${label}/${principal.label} on ${path}`);
    }
    // Not on any roster: the teacher report denies without an existence clue;
    // an ENDED relationship names its reason exactly like the per-learner reads.
    const rosterCode = code.startsWith("policy.denied_status_") ? code : "no_relationship";
    assertDenied(await get(app, teacherReport, principal.token), rosterCode, `${label}/${principal.label} on ${teacherReport}`);
    await assertListsNothing(principal);
    await assertNotOnAnyList(principal);
  }

  // ── 1b. Teacher tombstones (C01 fix 1, F1): a REVOKED / EXPIRED / SUSPENDED
  //        canonical teacher grant fails every read closed although the stale
  //        ACCEPTED learner_teachers link is still there — including the IEP
  //        goals summary, the IEP profile, the therapy goals and the roster
  //        report, and the goal lists.
  const teacherClosed: Array<[Principal, string]> = [
    [p.teacherRevoked, "policy.denied_status_revoked"],
    [p.teacherExpired, "policy.denied_status_expired"],
    [p.teacherSuspended, "policy.denied_status_suspended"],
  ];
  for (const [principal, code] of teacherClosed) {
    for (const path of ALL_PATHS) {
      // The clinical brain profiles never consult the teacher relationship
      // (allowTeacher: false), so their denial is "no grant" (or the resolver's
      // own "suspended" for a paused grant it loaded) — the ended relationship
      // is not what closes those reads. Every other path names it exactly.
      const expected = CLINICAL_ONLY.includes(path) ? new RegExp(`^(policy\\.denied_no_grant|${code.replace(".", "\\.")})$`) : code;
      assertDenied(await get(app, path, principal.token), expected, `${label}/${principal.label} on ${path}`);
    }
    const report = await get(app, teacherReport, principal.token);
    assertDenied(report, code, `${label}/${principal.label} on ${teacherReport}`);
    await assertListsNothing(principal);
    // C01 fix 2 (F1) + fix 3 (F3/F4/F5): the roster surfaces, the unified
    // teacher roster, connected-learners and the curriculum / weekly-plan
    // lists are the same canonical decision — an ended teacher relationship
    // lists the learner nowhere.
    await assertNotOnAnyList(principal, { teacher: true });
  }

  // ── 1c. Therapist tombstones and a zero-permission canonical therapist grant
  //        (C01 fix 2, F2): the per-learner reads deny with the reason AND the
  //        caseload surfaces (caseload / today / kpis / sessions / reports /
  //        session-notes / notes-due-count) list neither the learner nor their
  //        clinical sessions, on both connections.
  const therapistClosed: Array<[Principal, string]> = [
    [p.therapistExpired, "policy.denied_status_expired"],
    [p.therapistRevoked, "policy.denied_status_revoked"],
    [p.therapistZeroGrant, "policy.denied_no_grant"],
  ];
  for (const [principal, code] of therapistClosed) {
    // C01 fix 3 (F1, blocking): the therapist-scoped CLINICAL brain read
    // (functioning-level / sensory / disability profile + IEP + therapy
    // goals) is closed with the same reason as every other read.
    for (const path of [paths.sessions, paths.detail, paths.therapistGoals, paths.iepProgress, paths.recommendations, paths.brainTherapist, paths.brainCaregiver]) {
      assertDenied(await get(app, path, principal.token), code, `${label}/${principal.label} on ${path}`);
    }
    await assertListsNothing(principal);
    await assertNotOnAnyList(principal);
  }

  // ── 1d. Ghost-vs-real on the role-scoped brain reads and the session-note
  //        history (C01 fix 3, F7): a stranger's denial for the REAL learner /
  //        session equals the denial for an id that does not exist.
  {
    const ghost = "00000000-0000-4000-8000-00000000c003";
    for (const suffix of ["brain/teacher", "brain/caregiver", "brain/therapist"]) {
      const real = await get(app, `/api/family/collaboration/${L}/${suffix}`, p.stranger.token);
      const fake = await get(app, `/api/family/collaboration/${ghost}/${suffix}`, p.stranger.token);
      assertDenied(real, "policy.denied_no_grant", `${label}/${p.stranger.label} on ${suffix}`);
      assert.equal(real.statusCode, fake.statusCode, `${label}: ${suffix} status must not reveal existence`);
      assert.deepEqual(real.json(), fake.json(), `${label}: ${suffix} body must not reveal existence`);
    }
  }

  // ── 2. No existence clue: a stranger's denial for the REAL learner equals the
  //       denial for a learner id that does not exist.
  const ghost = "00000000-0000-4000-8000-00000000c001";
  for (const suffix of ["reports", "sessions", "detail", "activity", "holiday-plans", "holiday-plans/eligibility"]) {
    const real = await get(app, `/api/family/learners/${L}/${suffix}`, p.stranger.token);
    const fake = await get(app, `/api/family/learners/${ghost}/${suffix}`, p.stranger.token);
    assert.equal(real.statusCode, fake.statusCode, `${label}: ${suffix} status must not reveal existence`);
    assert.deepEqual(real.json(), fake.json(), `${label}: ${suffix} body must not reveal existence`);
  }

  // ── 3. Academic-only grant: reads the academic surfaces, denied the clinical
  //       ones, and never receives the functioning level / therapy existence.
  {
    const a = p.academicGrant;
    const reports = await get(app, paths.reports, a.token);
    assert.equal(reports.statusCode, 200, `${label}/${a.label} reports: ${reports.body}`);
    const types = reports.json().map((r: any) => r.type).sort();
    assert.deepEqual(types, ["iep", "progress"], `${label}/${a.label}: reports carry progress + IEP (goals.view) but NO therapy entry`);

    const detail = await get(app, paths.detail, a.token);
    assert.equal(detail.statusCode, 200, `${label}/${a.label} detail: ${detail.body}`);
    const d = detail.json();
    assert.equal(d.firstName, "Policy", `${label}: base detail projection`);
    assert.equal(d.gradeBand, "Grade 4", `${label}: gradeBandLabel projection`);
    assert.ok(!("functioningLevel" in d), `${label}/${a.label}: functioningLevel must NOT ride along on an academic detail read (${detail.body})`);
    assert.equal(d.hasIep, true, `${label}/${a.label}: goals.view discloses IEP existence`);

    const activity = await get(app, paths.activity, a.token);
    assert.equal(activity.statusCode, 200);
    assert.ok(activity.json().some((e: any) => e.kind === "iep"), `${label}/${a.label}: goals.view sees the iep milestone`);

    assert.equal((await get(app, paths.sessions, a.token)).statusCode, 200, `${label}/${a.label} sessions (progress.view)`);
    assert.equal((await get(app, paths.engagement, a.token)).statusCode, 200);
    assert.equal((await get(app, paths.iepProgress, a.token)).statusCode, 200, `${label}/${a.label} IEP progress (goals.view)`);
    assert.equal((await get(app, paths.recommendations, a.token)).statusCode, 200);
    assert.equal((await get(app, paths.rewards, a.token)).statusCode, 200);
    assert.equal((await get(app, paths.observations, a.token)).statusCode, 200);

    assertDenied(await get(app, paths.brain, a.token), "policy.denied_no_grant", `${label}/${a.label} brain (clinical)`);
    assert.equal((await get(app, paths.iepProfile, a.token)).statusCode, 403, `${label}/${a.label}: IEP profile is clinical`);
    // C01 fix 3: the therapist-scoped clinical view is the same decision as
    // /brain; the caregiver-scoped summary is a progress read WITHOUT the
    // accommodation count (support metadata) for a non-clinical grant.
    assertDenied(await get(app, paths.brainTherapist, a.token), "policy.denied_no_grant", `${label}/${a.label} brain/therapist (clinical)`);
    assertDenied(await get(app, paths.brainTeacher, a.token), "policy.denied_no_grant", `${label}/${a.label} brain/teacher (IEP profile)`);
    const summary = await get(app, paths.brainCaregiver, a.token);
    assert.equal(summary.statusCode, 200, `${label}/${a.label} brain/caregiver: ${summary.body}`);
    if (onOwner) {
      assert.ok(!("activeAccommodationCount" in summary.json().summary), `${label}/${a.label}: accommodation count withheld without the clinical policy`);
      assert.deepEqual(summary.json().withheld, ["activeAccommodationCount"]);
    }
  }

  // ── 4. Clinical key WITHOUT the sensitive category → sensitivity denial,
  //       and the detail read still withholds the functioning level.
  {
    const k = p.keyWithoutCategory;
    assertDenied(await get(app, paths.brain, k.token), "policy.denied_sensitivity", `${label}/${k.label} brain`);
    const d = await get(app, paths.detail, k.token);
    assert.equal(d.statusCode, 200, d.body);
    assert.ok(!("functioningLevel" in d.json()), `${label}/${k.label}: no category → no functioning level`);
    assert.ok(!("hasIep" in d.json()), `${label}/${k.label}: no goals.view → no IEP flag`);
  }

  // ── 5. Schedule-only grant: sessions yes; reports/progress/IEP no; detail
  //       is the bare record (no functioning level, no IEP flag); activity is
  //       the dashboard feed WITHOUT iep-kind rows.
  {
    const s = p.scheduleGrant;
    assert.equal((await get(app, paths.sessions, s.token)).statusCode, 200, `${label}/${s.label} sessions (schedule.view)`);
    assertDenied(await get(app, paths.reports, s.token), "policy.denied_no_grant", `${label}/${s.label} reports`);
    assert.equal((await get(app, paths.iepProgress, s.token)).statusCode, 403, `${label}/${s.label} IEP progress`);
    assert.equal((await get(app, paths.recommendations, s.token)).statusCode, 403);
    const d = await get(app, paths.detail, s.token);
    assert.equal(d.statusCode, 200, d.body);
    const body = d.json();
    assert.equal(body.firstName, "Policy");
    assert.ok(!("functioningLevel" in body), `${label}/${s.label}: no functioning level`);
    assert.ok(!("hasIep" in body), `${label}/${s.label}: IEP existence must not ride along`);
    const activity = await get(app, paths.activity, s.token);
    assert.equal(activity.statusCode, 200, `${label}/${s.label} activity (dashboard.view): ${activity.body}`);
    const kinds = activity.json().map((e: any) => e.kind);
    assert.ok(kinds.includes("lesson"), `${label}/${s.label}: lesson milestone visible`);
    assert.ok(!kinds.includes("iep"), `${label}/${s.label}: iep-kind milestone filtered out`);
  }

  // ── 5b. Goal lists follow the decision (C01 fix 1, F2): goals.view lists
  //        the learner's goals; a schedule-only grant (no goals.view) lists
  //        nothing although its relationship is ACCEPTED.
  for (const principal of [p.parent, p.academicGrant, p.fullSupport, p.teacher, p.parentInvitedTherapist, p.crossTenant]) {
    assert.equal((await listed("/api/family/iep-goals", principal.token)).length, 1, `${label}/${principal.label}: lists the IEP goal`);
    assert.equal((await listed("/api/family/therapy-goals", principal.token)).length, 1, `${label}/${principal.label}: lists the therapy goal`);
  }
  await assertListsNothing(p.scheduleGrant);
  assertDenied(await get(app, paths.therapistGoals, p.scheduleGrant.token), "policy.denied_no_grant", `${label}/${p.scheduleGrant.label} therapist goals`);
  assert.equal((await get(app, paths.therapistGoals, p.parentInvitedTherapist.token)).statusCode, 200, `${label}: parent-invited therapist reads their goals surface`);

  // ── 6. Full-support clinical grant: everything, including the extras.
  {
    const f = p.fullSupport;
    const reports = await get(app, paths.reports, f.token);
    assert.equal(reports.statusCode, 200, reports.body);
    assert.deepEqual(reports.json().map((r: any) => r.type).sort(), ["iep", "progress", "therapy"], `${label}/${f.label}: all report entries`);
    const d = (await get(app, paths.detail, f.token)).json();
    assert.equal(d.functioningLevel, 2, `${label}/${f.label}: SUPPORTED → 2`);
    assert.equal(d.hasIep, true);
    assert.equal((await get(app, paths.brain, f.token)).statusCode, 200, `${label}/${f.label} brain`);
    assert.equal((await get(app, paths.iepProfile, f.token)).statusCode, 200, `${label}/${f.label} IEP profile`);
    // C01 fix 3: the clinical grant holds the therapist-scoped view with both
    // goal tiers, and the connected-learners row carries the level.
    const scopedBrain = await get(app, paths.brainTherapist, f.token);
    assert.equal(scopedBrain.statusCode, 200, `${label}/${f.label} brain/therapist: ${scopedBrain.body}`);
    if (onOwner) {
      assert.equal(scopedBrain.json().iepGoals?.length, 1, `${label}/${f.label}: goals.view → IEP goals`);
      assert.equal(scopedBrain.json().therapyGoals?.length, 1, `${label}/${f.label}: goals.view → therapy goals`);
      assert.ok(!("withheld" in scopedBrain.json()), `${label}/${f.label}: nothing withheld`);
    }
    const connected = await get(app, connectedLearners, f.token);
    assert.equal(connected.statusCode, 200, connected.body);
    const row = connected.json().find((r: any) => r.id === L);
    assert.ok(row, `${label}/${f.label}: connected-learners lists the learner`);
    assert.equal(row.functioningLevel, "SUPPORTED", `${label}/${f.label}: clinical grant sees the level`);
  }

  // ── 7. Parent-owner and learner-self keep the full payload.
  for (const owner of [p.parent, p.self]) {
    const d = await get(app, paths.detail, owner.token);
    assert.equal(d.statusCode, 200, `${label}/${owner.label} detail: ${d.body}`);
    const body = d.json();
    assert.equal(body.firstName, "Policy");
    assert.equal(body.functioningLevel, 2, `${label}/${owner.label}: full authority sees the level`);
    assert.equal(body.hasIep, true);
    assert.equal(body.guardianIds?.[0], fx.parentId);
    assert.equal(body.streakDays, 3);
    const reports = await get(app, paths.reports, owner.token);
    assert.equal(reports.statusCode, 200, reports.body);
    assert.deepEqual(reports.json().map((r: any) => r.type).sort(), ["iep", "progress", "therapy"]);
    assert.equal((await get(app, paths.sessions, owner.token)).json().length, 1, `${label}/${owner.label} sessions`);
    assert.equal((await get(app, paths.activity, owner.token)).json().length, 2, `${label}/${owner.label} activity (both kinds)`);
    assert.equal((await get(app, paths.brain, owner.token)).statusCode, 200);
    assert.equal((await get(app, paths.iepProfile, owner.token)).statusCode, 200);
    for (const path of [paths.brainTeacher, paths.brainCaregiver, paths.brainTherapist]) {
      assert.equal((await get(app, path, owner.token)).statusCode, 200, `${label}/${owner.label} on ${path}`);
    }
  }

  // ── 7b. Co-parents (C01 fix 1, F7): a canonical `guardian` grant or an
  //        ACCEPTED learner_parents seat holds the owner's full read; a
  //        REVOKED guardian grant beside a stale ACTIVE seat is a conflict and
  //        fails closed with the ended-relationship reason.
  for (const co of [p.coParentGrant, p.coParentSeat]) {
    const d = await get(app, paths.detail, co.token);
    assert.equal(d.statusCode, 200, `${label}/${co.label} detail: ${d.body}`);
    assert.equal(d.json().functioningLevel, 2, `${label}/${co.label}: co-parent holds the full record`);
    assert.equal(d.json().hasIep, true);
    assert.deepEqual((await get(app, paths.reports, co.token)).json().map((r: any) => r.type).sort(), ["iep", "progress", "therapy"], `${label}/${co.label} reports`);
    assert.equal((await get(app, paths.brain, co.token)).statusCode, 200, `${label}/${co.label} brain`);
    assert.equal((await get(app, paths.iepProfile, co.token)).statusCode, 200, `${label}/${co.label} IEP profile`);
    assert.equal((await listed("/api/family/iep-goals", co.token)).length, 1, `${label}/${co.label} lists the IEP goal`);
  }
  for (const path of [paths.detail, paths.reports, paths.brain]) {
    assertDenied(await get(app, path, p.coParentRevoked.token), "policy.denied_status_revoked", `${label}/${p.coParentRevoked.label} on ${path}`);
  }
  await assertListsNothing(p.coParentRevoked);

  // ── 8. Legitimate cross-tenant collaborator (accepted legacy caregiver link
  //       from another tenant): catalogue caregiver defaults — reports,
  //       sessions, detail, activity, IEP goals; NO clinical.
  {
    const c = p.crossTenant;
    const reports = await get(app, paths.reports, c.token);
    assert.equal(reports.statusCode, 200, `${label}/${c.label} reports: ${reports.body}`);
    assert.deepEqual(reports.json().map((r: any) => r.type).sort(), ["iep", "progress"], `${label}/${c.label}: no therapy entry without clinical scope`);
    const d = await get(app, paths.detail, c.token);
    assert.equal(d.statusCode, 200, `${label}/${c.label} detail: ${d.body}`);
    assert.equal(d.json().firstName, "Policy");
    assert.ok(!("functioningLevel" in d.json()), `${label}/${c.label}: no clinical → no level`);
    assert.equal(d.json().hasIep, true);
    assert.equal((await get(app, paths.sessions, c.token)).statusCode, 200);
    assert.equal((await get(app, paths.activity, c.token)).statusCode, 200);
    assertDenied(await get(app, paths.brain, c.token), "policy.denied_no_grant", `${label}/${c.label} brain`);
    // C01 fix 3 (F2/F4): the caregiver-scoped summary is readable WITHOUT the
    // accommodation count; connected-learners lists the learner WITHOUT the
    // functioning level (both are clinical / support metadata).
    assertDenied(await get(app, paths.brainTherapist, c.token), "policy.denied_no_grant", `${label}/${c.label} brain/therapist`);
    const summary = await get(app, paths.brainCaregiver, c.token);
    assert.equal(summary.statusCode, 200, `${label}/${c.label} brain/caregiver: ${summary.body}`);
    if (onOwner) assert.ok(!("activeAccommodationCount" in summary.json().summary), `${label}/${c.label}: no accommodation count`);
    const connected = await get(app, connectedLearners, c.token);
    assert.equal(connected.statusCode, 200, connected.body);
    const row = connected.json().find((r: any) => r.id === L);
    assert.ok(row, `${label}/${c.label}: genuine cross-tenant collaborator keeps the connected learner (${connected.body})`);
    assert.equal(row.name, "Policy Kid (3-5)");
    assert.ok(!("functioningLevel" in row), `${label}/${c.label}: functioningLevel must not ride along (${connected.body})`);
    assert.deepEqual(row.withheld, ["functioningLevel"]);
  }

  // ── 9. Parent-invited therapist (legacy link): catalogue defaults grant
  //       profile/progress/recommendations/goals but NOT reports, clinical.
  {
    const t = p.parentInvitedTherapist;
    assert.equal((await get(app, paths.sessions, t.token)).statusCode, 200, `${label}/${t.label} sessions (therapist.progress.view)`);
    assert.equal((await get(app, paths.iepProgress, t.token)).statusCode, 200, `${label}/${t.label} IEP progress (therapist.goals.view)`);
    assert.equal((await get(app, paths.recommendations, t.token)).statusCode, 200);
    const d = await get(app, paths.detail, t.token);
    assert.equal(d.statusCode, 200, d.body);
    assert.ok(!("functioningLevel" in d.json()), `${label}/${t.label}: parent-invited default has no clinical scope`);
    assertDenied(await get(app, paths.reports, t.token), "policy.denied_no_grant", `${label}/${t.label} reports (reports.view default deny)`);
    assert.equal((await get(app, paths.iepProfile, t.token)).statusCode, 403, `${label}/${t.label} IEP profile is clinical`);
    assertDenied(await get(app, paths.brain, t.token), "policy.denied_no_grant", `${label}/${t.label} brain`);
    // C01 fix 3 (F1): the therapist-scoped clinical view is the SAME decision
    // as /brain — the parent-invited default (no clinical category) is denied
    // there too, and the connected-learners row carries no functioning level.
    assertDenied(await get(app, paths.brainTherapist, t.token), "policy.denied_no_grant", `${label}/${t.label} brain/therapist`);
    {
      const connected = await get(app, connectedLearners, t.token);
      assert.equal(connected.statusCode, 200, connected.body);
      const row = connected.json().find((r: any) => r.id === L);
      assert.ok(row, `${label}/${t.label}: connected-learners lists the learner`);
      assert.ok(!("functioningLevel" in row), `${label}/${t.label}: no clinical scope → no level on connected-learners`);
    }
    if (onOwner) {
      // The LIVE relationship keeps its caseload (the therapist app's first
      // screen), with the tiers the catalogue defaults cover: IEP flag +
      // goal count (goals.view), mastery (progress.view), sessions
      // (progress.view). The learners read in therapist.ts is unscoped, so on
      // the RLS role the caseload is empty for everyone (reported limitation).
      const caseload = await get(app, "/api/family/therapist/caseload", t.token);
      assert.equal(caseload.statusCode, 200, caseload.body);
      const row = caseload.json().find((r: any) => r.id === L);
      assert.ok(row, `${label}/${t.label}: live parent-invited therapist keeps the learner on the caseload`);
      assert.equal(row.name, "Policy Kid");
      assert.equal(row.hasIep, true);
      assert.equal(row.goalsCount, 1);
      assert.ok("mastery" in row && "todaySessions" in row, `${label}/${t.label}: defaults cover mastery + sessions`);
      assert.ok(!("withheld" in row), `${label}/${t.label}: nothing withheld under the catalogue defaults`);
      // And the session-note list accepts the learner filter (200, may be empty).
      assert.equal((await get(app, `/api/family/therapist/session-notes?learnerId=${L}`, t.token)).statusCode, 200);
    }
  }

  // ── 10. Teacher link: academic reads + IEP goals; clinical brain withheld.
  {
    const t = p.teacher;
    const reports = await get(app, paths.reports, t.token);
    assert.equal(reports.statusCode, 200, `${label}/${t.label} reports: ${reports.body}`);
    assert.deepEqual(reports.json().map((r: any) => r.type).sort(), ["iep", "progress"]);
    const d = await get(app, paths.detail, t.token);
    assert.equal(d.statusCode, 200, d.body);
    assert.ok(!("functioningLevel" in d.json()), `${label}/${t.label}: teacher never gets the clinical level`);
    assert.equal(d.json().hasIep, true);
    assert.equal((await get(app, paths.iepProfile, t.token)).statusCode, 200, `${label}/${t.label}: accommodations the teacher implements`);
    assertDenied(await get(app, paths.brain, t.token), DENIED_ANY, `${label}/${t.label} brain`);
    // C01 fix 3: the teacher-scoped brain view (IEP profile policy) stays with
    // the live relationship; the clinical therapist view does not; the unified
    // roster and connected-learners list the learner WITHOUT the level.
    assert.equal((await get(app, paths.brainTeacher, t.token)).statusCode, 200, `${label}/${t.label} brain/teacher`);
    assertDenied(await get(app, paths.brainTherapist, t.token), DENIED_ANY, `${label}/${t.label} brain/therapist`);
    {
      const roster = await get(app, "/api/teacher/roster", t.token);
      assert.equal(roster.statusCode, 200, roster.body);
      const row = roster.json().find((r: any) => r.learnerId === L);
      assert.ok(row, `${label}/${t.label}: live teacher keeps the learner on /api/teacher/roster (${roster.body})`);
      assert.equal(row.source, "parent_invite");
      assert.equal(row.learnerName, "Policy Kid (3-5)");
      assert.ok(!("functioningLevel" in row), `${label}/${t.label}: /api/teacher/roster never carries the clinical level (${roster.body})`);
      assert.deepEqual(row.withheld, ["functioningLevel"]);
      const connected = await get(app, connectedLearners, t.token);
      assert.equal(connected.statusCode, 200, connected.body);
      const c = connected.json().find((r: any) => r.id === L);
      assert.ok(c, `${label}/${t.label}: connected-learners lists the learner`);
      assert.ok(!("functioningLevel" in c), `${label}/${t.label}: no level on connected-learners`);
    }
    if (onOwner) {
      // The curriculum / weekly-plan learner lists read `learners` unscoped
      // (empty on the RLS role for everyone — reported limitation).
      for (const path of ["/api/teacher/curriculum/assignable-learners", "/api/teacher/learning-contexts"]) {
        const res = await get(app, path, t.token);
        assert.equal(res.statusCode, 200, `${label}/${t.label} on ${path}: ${res.body}`);
        assert.ok(String(res.body).includes(L), `${label}/${t.label} on ${path}: live teacher keeps the learner`);
      }
      const report = await get(app, teacherReport, t.token);
      assert.equal(report.statusCode, 200, `${label}/${t.label} roster report: ${report.body}`);
      assert.equal(report.json().hasIep, true, `${label}/${t.label}: live teacher relationship keeps the IEP rows`);
      assert.equal(report.json().goals.length, 1);
      // C01 fix 2 (F1): the LIVE relationship keeps the roster surfaces.
      const students = await get(app, "/api/family/teacher/students", t.token);
      assert.equal(students.statusCode, 200, students.body);
      const row = students.json().find((r: any) => r.id === L);
      assert.ok(row, `${label}/${t.label}: live teacher keeps the learner on the roster`);
      assert.equal(row.provisioning, "parent_invite");
      assert.equal(row.hasIep, true);
      const gradebook = await get(app, "/api/family/teacher/gradebook", t.token);
      assert.ok(gradebook.json().learners.some((r: any) => r.learnerId === L), `${label}/${t.label}: gradebook lists the learner`);
      const calendar = await get(app, "/api/family/teacher/calendar", t.token);
      assert.ok(calendar.json().events.some((e: any) => e.kind === "iep" && e.learnerId === L), `${label}/${t.label}: IEP review event for the rostered learner`);
    }
  }

  // ── 11. District caseload therapist: membership IS the clinical authority.
  {
    const c = p.caseloadTherapist;
    const d = await get(app, paths.detail, c.token);
    assert.equal(d.statusCode, 200, `${label}/${c.label} detail: ${d.body}`);
    assert.equal(d.json().functioningLevel, 2);
    assert.equal((await get(app, paths.brain, c.token)).statusCode, 200, `${label}/${c.label} brain`);
    assert.deepEqual((await get(app, paths.reports, c.token)).json().map((r: any) => r.type).sort(), ["iep", "progress", "therapy"]);
    // C01 fix 3 (F1): the clinical authority reads the therapist-scoped view
    // (the legacy-link gate used to refuse the caseload clinician) with every
    // tier, and connected-learners carries the level.
    const scopedBrain = await get(app, paths.brainTherapist, c.token);
    assert.equal(scopedBrain.statusCode, 200, `${label}/${c.label} brain/therapist: ${scopedBrain.body}`);
    if (onOwner) {
      const body = scopedBrain.json();
      assert.ok(body.brainState && "functioningLevelProfile" in body.brainState, `${label}/${c.label}: clinical brain state`);
      assert.equal(body.iepGoals?.length, 1);
      assert.equal(body.therapyGoals?.length, 1);
      assert.ok(!("withheld" in body));
      const caseload = await get(app, "/api/family/therapist/caseload", c.token);
      assert.equal(caseload.statusCode, 200, caseload.body);
      assert.ok(caseload.json().some((r: any) => r.id === L && r.hasIep === true && r.focus === "speech"), `${label}/${c.label}: district caseload membership lists the learner with the goals tier (focus)`);
    }
    const connected = await get(app, connectedLearners, c.token);
    assert.equal(connected.statusCode, 200, connected.body);
    assert.equal(connected.json().find((r: any) => r.id === L)?.functioningLevel, "SUPPORTED", `${label}/${c.label}: clinical authority sees the level`);
  }

  // ── 12. Holiday-learning plan reads (C01 fix round 5, F1): the canonical
  //        HOLIDAY_PLAN_READ decision — schedule / assignments / dashboard
  //        keys for a caregiver grant; owner / co-parent / self / caseload
  //        via the fast paths; teachers and therapist grants are not in the
  //        reader set. `readOnly` is false for the parent-owner ONLY
  //        (mutation authority is unchanged and explicit).
  {
    const readsPlan = async (principal: Principal, readOnly: boolean) => {
      const list = await get(app, paths.holidayPlans, principal.token);
      assert.equal(list.statusCode, 200, `${label}/${principal.label} holiday-plans: ${list.body}`);
      assert.equal(list.json().readOnly, readOnly, `${label}/${principal.label}: readOnly`);
      assert.equal(list.json().plans.length, 1, `${label}/${principal.label}: lists the ACTIVE plan`);
      const detail = await get(app, paths.holidayPlan, principal.token);
      assert.equal(detail.statusCode, 200, `${label}/${principal.label} holiday-plan detail: ${detail.body}`);
      assert.equal(detail.json().readOnly, readOnly);
      assert.equal(detail.json().rationale, "Winter break reading momentum for Policy Kid");
      const eligibility = await get(app, paths.holidayEligibility, principal.token);
      assert.equal(eligibility.statusCode, 200, `${label}/${principal.label} holiday eligibility: ${eligibility.body}`);
    };
    await readsPlan(p.parent, false);
    // keyWithoutCategory carries caregiver.dashboard.view: the plan is not a
    // sensitive read, so that key alone reads it (the missing clinical
    // category only closes the clinical surfaces, §4).
    for (const principal of [p.self, p.coParentGrant, p.coParentSeat, p.caseloadTherapist, p.academicGrant, p.scheduleGrant, p.fullSupport, p.crossTenant, p.keyWithoutCategory]) {
      await readsPlan(principal, true);
    }
    // Not in the reader set: the education-team relationship (allowTeacher:
    // false), the therapist catalogue (no therapist.* key authorizes the
    // family's break plan) and every ended therapist / co-parent
    // relationship. The denial carries no plan string.
    const notReaders = [p.teacher, p.parentInvitedTherapist, p.coParentRevoked, p.therapistExpired, p.therapistRevoked, p.therapistZeroGrant];
    for (const principal of notReaders) {
      for (const path of HOLIDAY_PATHS) {
        const res = await get(app, path, principal.token);
        assertDenied(res, DENIED_ANY, `${label}/${principal.label} on ${path}`);
        for (const s of PLAN_STRINGS) assert.ok(!String(res.body).includes(s), `${label}/${principal.label} on ${path}: denial carries "${s}"`);
      }
    }
    assertDenied(await get(app, paths.holidayPlan, p.coParentRevoked.token), "policy.denied_status_revoked", `${label}/${p.coParentRevoked.label} holiday-plan detail`);
    // The closed principals of §1 already answered 403 on every holiday path;
    // pin that the body carried nothing of the plan either.
    for (const principal of [p.zeroGrant, p.expiredGrant, p.revokedWithLegacy, p.removedLegacy, p.stranger]) {
      for (const path of HOLIDAY_PATHS) {
        const res = await get(app, path, principal.token);
        assert.equal(res.statusCode, 403, `${label}/${principal.label} on ${path}`);
        for (const s of PLAN_STRINGS) assert.ok(!String(res.body).includes(s), `${label}/${principal.label} on ${path}: denial carries "${s}"`);
      }
    }
  }
}
