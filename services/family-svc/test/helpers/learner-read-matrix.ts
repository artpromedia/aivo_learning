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
    caseloadAssignments,
    brainStates,
    iepGoals,
    learnerMilestones,
    lessonSessions,
    learnerStreaks,
  } = await import("@aivo/db");
  const { permissionsForPreset, getLearnerPermission } = await import("@aivo/security");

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
      dateOfBirth: new Date("2016-01-15T00:00:00Z"),
    } as any)
    .returning();

  // Data domains so every report/activity/session entry has a real row.
  await db.insert(brainStates).values({ tenantId: tA.id, learnerId: learner.id } as any);
  await db.insert(iepGoals).values({ learnerId: learner.id, goalText: "Read grade-level text", domain: "Reading" } as any);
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
        ...(args.status === "REVOKED" ? { revokedAt: new Date() } : {}),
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
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await registerEngagementRoutes(app);
  await registerIepRoutes(app);
  await registerRecommendationRoutes(app);
  await registerRewardsRoutes(app);
  await registerObservationRoutes(app);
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
  };
  const ALL_PATHS = Object.values(paths);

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
      const res = await get(app, path, principal.token);
      // Routes that predate the structured body still send {error} only:
      // engagement/iep/recommendations/rewards/observations. reports-recs
      // routes send the full { error, code } body.
      assert.equal(res.statusCode, 403, `${label}/${principal.label} on ${path}: expected 403, got ${res.statusCode}: ${res.body}`);
      const body = res.json();
      for (const k of SENSITIVE_KEYS) assert.ok(!(k in body), `${label}/${principal.label} on ${path}: denial leaks ${k}`);
      if (path.startsWith(`/api/family/learners/${L}/`) && ["reports", "sessions", "detail", "activity", "brain", "engagement"].some((s) => path.endsWith(s))) {
        assertDenied(res, code, `${label}/${principal.label} on ${path}`);
      }
    }
  }

  // ── 2. No existence clue: a stranger's denial for the REAL learner equals the
  //       denial for a learner id that does not exist.
  const ghost = "00000000-0000-4000-8000-00000000c001";
  for (const suffix of ["reports", "sessions", "detail", "activity"]) {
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
  }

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
  }

  // ── 11. District caseload therapist: membership IS the clinical authority.
  {
    const c = p.caseloadTherapist;
    const d = await get(app, paths.detail, c.token);
    assert.equal(d.statusCode, 200, `${label}/${c.label} detail: ${d.body}`);
    assert.equal(d.json().functioningLevel, 2);
    assert.equal((await get(app, paths.brain, c.token)).statusCode, 200, `${label}/${c.label} brain`);
    assert.deepEqual((await get(app, paths.reports, c.token)).json().map((r: any) => r.type).sort(), ["iep", "progress", "therapy"]);
  }
}
