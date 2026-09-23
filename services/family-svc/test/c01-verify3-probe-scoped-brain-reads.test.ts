/**
 * C01 verifier probe (round 3) — refutation attempts against "every mounted
 * family-svc endpoint decides canonically" and "functioning level, IEP/therapy
 * existence and support metadata must not ride along without the
 * corresponding policy", aimed at mounted reads the rounds 0-2 inventories
 * never reached:
 *
 *   1. GET /api/family/collaboration/:learnerId/brain/{therapist,caregiver,teacher}
 *      (routes/collaboration.ts) — role-scoped BRAIN reads gated on an ACCEPTED
 *      legacy link alone (no canonical grant, tombstone, expiry, permission or
 *      sensitivity). The therapist variant returns the clinical brain state
 *      (functioningLevelProfile, sensoryProfile, disabilitySignals, iepProfile),
 *      every IEP goal and every therapy goal — the superset of what
 *      /api/family/learners/:id/brain (CLINICAL_PROFILE_READ) denies the same
 *      principals in the shared matrix.
 *   2. GET /api/teacher/roster (routes/collaboration.ts) — parent-invite path on
 *      ACCEPTED learner_teachers rows; returns learnerName, gradeLevel,
 *      functioningLevel, parentName, parentEmail (web: getTeacherRoster).
 *   3. GET /api/family/therapist/caseload + /kpis — the row's `focus` (therapy
 *      goal domain) and the KPI session counts ride on THERAPIST_CASELOAD_READ
 *      without the THERAPY_GOALS_READ / THERAPY_SESSIONS_READ tiers the
 *      implementer declared for that surface.
 *   4. verifyLearnerAccess with a runtime-undefined policy: the relationship
 *      fast paths (teacher here) run BEFORE the `policy.actions` dereference
 *      that produces the documented "authorization_unavailable" denial.
 *
 * Every assertion uses the shared matrix principals (test/helpers/
 * learner-read-matrix.ts). List/field assertions are soft-collected so one run
 * names every leaking surface. Skipped without DATABASE_URL (repo convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, type MatrixFixture, type Principal } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture; profileOnlyTherapist: Principal } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function mountProbeApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } = await import("../src/routes/collaboration.js");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { registerEngagementRoutes } = await import("../src/routes/engagement.js");
  resetInviteRateLimitsForTest();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerTherapistRoutes(app);
  // The canonical clinical read (/api/family/learners/:id/brain) is the reference the scoped reads are compared against.
  await registerEngagementRoutes(app);
  await app.ready();
  return app;
}

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, users, learnerAccessGrants, accessGrantPermissions, therapySessions } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const fx = await seedMatrix(db);

  // A parent-invited therapist whose canonical ACCEPTED grant carries ONLY
  // `therapist.profile.view` (no goals / schedule / progress key): on the
  // caseload under THERAPIST_CASELOAD_READ, every declared tier withheld.
  const [u] = await db
    .insert(users)
    .values({ tenantId: fx.tenantA, name: "c01-therapist-profile-only", role: "THERAPIST", email: `c01-profile-only-${Date.now()}-${process.pid}@test.local`, emailVerified: true } as any)
    .returning();
  const [grant] = await db
    .insert(learnerAccessGrants)
    .values({
      tenantId: fx.tenantA,
      learnerId: fx.learnerId,
      grantedBy: fx.parentId,
      userId: u.id,
      relationship: "parent_invited_therapist",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      expiresAt: null,
    } as any)
    .returning();
  await db.insert(accessGrantPermissions).values({ grantId: grant.id, permissionKey: "therapist.profile.view", sensitiveCategory: null, grantedBy: fx.parentId } as any);
  // A therapy session in the future: counted by /kpis "Upcoming" for every
  // caseload learner regardless of the sessions tier.
  await db.insert(therapySessions).values({
    tenantId: fx.tenantA,
    learnerId: fx.learnerId,
    sessionDate: new Date(Date.now() + 3_600_000),
    notes: "Articulation drill — /r/ in initial position",
  } as any);
  const profileOnlyTherapist: Principal = {
    label: "profile-only canonical therapist grant",
    token: await signJWT({ sub: u.id, tenantId: fx.tenantA, role: "THERAPIST", email: u.email }, "10m"),
  };

  const app = await mountProbeApp(db);
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx, profileOnlyTherapist };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

const CLINICAL_KEYS = ["functioningLevelProfile", "sensoryProfile", "disabilitySignals", "iepProfile", "activeAccommodations", "iepGoals", "therapyGoals", "activeAccommodationCount", "masteryLevels", "curriculumAlignment"];

/** Soft-collect: a denied principal must not get 200, and never a clinical key. */
function mustDeny(res: any, principal: Principal, path: string, failures: string[]) {
  if (res.statusCode === 200) {
    const body = res.json() as Record<string, unknown>;
    const leaked = Object.keys(body).filter((k) => CLINICAL_KEYS.includes(k) || (body[k] && typeof body[k] === "object" && Object.keys(body[k] as object).some((kk) => CLINICAL_KEYS.includes(kk))));
    failures.push(`${principal.label} on ${path}: 200 (keys: ${Object.keys(body).join(",")}; clinical: ${leaked.join(",") || "-"})`);
  }
}

test("brain/therapist: an ended / empty canonical therapist relationship cannot read the clinical brain state through the stale legacy link", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const p = fx.principals;
  const path = `/api/family/collaboration/${fx.learnerId}/brain/therapist`;
  const failures: string[] = [];
  for (const principal of [p.therapistRevoked, p.therapistExpired, p.therapistZeroGrant]) {
    mustDeny(await get(app, path, principal.token), principal, path, failures);
  }
  // Control: the parent reads it.
  const parent = await get(app, path, p.parent.token);
  assert.equal(parent.statusCode, 200, `${p.parent.label} on ${path}: ${parent.body}`);
  // The district caseload clinician holds the clinical authority on every
  // canonical read (matrix §11: /brain 200) — a scoped read that decides on the
  // legacy link alone denies them while admitting the tombstoned links above.
  const caseload = await get(app, path, p.caseloadTherapist.token);
  if (caseload.statusCode !== 200) {
    failures.push(`${p.caseloadTherapist.label} on ${path}: ${caseload.statusCode} ${caseload.body} (the read is not the canonical decision: caseload authority is ignored)`);
  }
  assert.deepEqual(failures, [], `brain/therapist still authorizes on legacy-link existence:\n${failures.join("\n")}`);
});

test("brain/therapist: a LIVE parent-invited therapist without clinical scope does not receive the clinical profile the /brain read withholds", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const t = fx.principals.parentInvitedTherapist;
  // Reference: the canonical clinical read denies this principal (matrix §9).
  const canonical = await get(app, `/api/family/learners/${fx.learnerId}/brain`, t.token);
  assert.equal(canonical.statusCode, 403, `reference: ${canonical.body}`);
  const res = await get(app, `/api/family/collaboration/${fx.learnerId}/brain/therapist`, t.token);
  if (res.statusCode === 200) {
    const body = res.json() as any;
    const state = body.brainState ?? {};
    const leaked = ["functioningLevelProfile", "sensoryProfile", "disabilitySignals", "iepProfile"].filter((k) => k in state);
    const goals = Array.isArray(body.iepGoals) ? body.iepGoals.length : 0;
    assert.deepEqual(
      { leaked, iepGoals: goals, therapyGoals: Array.isArray(body.therapyGoals) ? body.therapyGoals.length : 0 },
      { leaked: [], iepGoals: 0, therapyGoals: 0 },
      `${t.label}: brain/therapist serves the clinical profile the canonical /brain read denies (${res.body.slice(0, 300)})`,
    );
  }
});

test("brain/caregiver and brain/teacher: tombstoned legacy links are closed; support metadata does not ride along without the policy", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const p = fx.principals;
  const failures: string[] = [];
  const caregiverPath = `/api/family/collaboration/${fx.learnerId}/brain/caregiver`;
  const teacherPath = `/api/family/collaboration/${fx.learnerId}/brain/teacher`;
  mustDeny(await get(app, caregiverPath, p.revokedWithLegacy.token), p.revokedWithLegacy, caregiverPath, failures);
  for (const principal of [p.teacherRevoked, p.teacherExpired, p.teacherSuspended]) {
    mustDeny(await get(app, teacherPath, principal.token), principal, teacherPath, failures);
  }
  // A live legacy caregiver WITHOUT clinical scope (catalogue defaults) may read
  // progress, but the accommodation count is support metadata (/detail withholds
  // the functioning level from this principal for the same reason).
  const cross = await get(app, caregiverPath, p.crossTenant.token);
  if (cross.statusCode === 200 && cross.json()?.summary && "activeAccommodationCount" in cross.json().summary) {
    failures.push(`${p.crossTenant.label} on ${caregiverPath}: activeAccommodationCount rides along without a clinical policy`);
  }
  // Controls: the live teacher and the parent keep the teacher-scoped read.
  for (const principal of [p.teacher, p.parent]) {
    const res = await get(app, teacherPath, principal.token);
    assert.equal(res.statusCode, 200, `${principal.label} on ${teacherPath}: ${res.body}`);
  }
  assert.deepEqual(failures, [], `role-scoped brain reads still authorize on legacy-link existence:\n${failures.join("\n")}`);
});

test("GET /api/teacher/roster: an ended teacher relationship lists nothing, and a live one never receives the functioning level", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const p = fx.principals;
  const failures: string[] = [];
  for (const principal of [p.teacherRevoked, p.teacherExpired, p.teacherSuspended]) {
    const res = await get(app, "/api/teacher/roster", principal.token);
    assert.equal(res.statusCode, 200, `${principal.label}: ${res.body}`);
    const body = String(res.body);
    if (body.includes(fx.learnerId)) failures.push(`${principal.label}: /api/teacher/roster lists the learner (${body.slice(0, 200)})`);
  }
  // Control: the LIVE teacher keeps the roster row — without the clinical level
  // (/detail withholds `functioningLevel` from every teacher: matrix §10).
  const live = await get(app, "/api/teacher/roster", p.teacher.token);
  assert.equal(live.statusCode, 200, live.body);
  const row = (live.json() as any[]).find((r) => r.learnerId === fx.learnerId);
  assert.ok(row, "live teacher keeps the learner on /api/teacher/roster");
  if (row.functioningLevel != null) failures.push(`${p.teacher.label}: /api/teacher/roster carries functioningLevel=${JSON.stringify(row.functioningLevel)} without the clinical policy`);
  assert.deepEqual(failures, [], failures.join("\n"));
});

test("therapist caseload tiers: `focus` (therapy goal domain) and the KPI session counts do not ride along without the goals / sessions policies", { skip: SKIP }, async () => {
  const { app, fx, profileOnlyTherapist } = await bootstrap();
  const failures: string[] = [];
  const caseload = await get(app, "/api/family/therapist/caseload", profileOnlyTherapist.token);
  assert.equal(caseload.statusCode, 200, caseload.body);
  const row = (caseload.json() as any[]).find((r) => r.id === fx.learnerId);
  assert.ok(row, "profile-only grant keeps the caseload row (THERAPIST_CASELOAD_READ = therapist.profile.view)");
  // The declared tiers ARE withheld …
  for (const k of ["hasIep", "goalsCount", "mastery", "todaySessions"]) {
    assert.ok(!(k in row), `tier ${k} must be withheld for a profile-only grant (${caseload.body.slice(0, 300)})`);
  }
  // … but the therapy-goal domain is projected unconditionally.
  if (row.focus != null) failures.push(`caseload row carries focus=${JSON.stringify(row.focus)} (therapy goal existence + domain) without therapist.goals.view`);
  // The sessions list itself is closed for this grant …
  const sessions = await get(app, "/api/family/therapist/sessions", profileOnlyTherapist.token);
  assert.equal(sessions.statusCode, 200, sessions.body);
  assert.ok(!String(sessions.body).includes(fx.learnerId), "sessions list withholds the learner's sessions (THERAPY_SESSIONS_READ)");
  // … while the KPI surface counts them.
  const kpis = await get(app, "/api/family/therapist/kpis", profileOnlyTherapist.token);
  assert.equal(kpis.statusCode, 200, kpis.body);
  const upcoming = (kpis.json() as any[]).find((k) => k.label === "Upcoming")?.value;
  if (upcoming !== "0") failures.push(`/therapist/kpis "Upcoming" = ${upcoming} for a grant whose sessions tier is withheld`);
  assert.deepEqual(failures, [], failures.join("\n"));
});

test("retired helper: a runtime-undefined policy fails closed for EVERY principal, not only grant-path ones", { skip: SKIP }, async () => {
  const { db, fx } = await bootstrap();
  const { verifyLearnerAccess } = await import("../src/auth.js");
  const { verifyJWT } = await import("@aivo/security");
  const teacher = (await verifyJWT(fx.principals.teacher.token)) as any;
  const decision = await (verifyLearnerAccess as any)(db, teacher, fx.learnerId);
  assert.deepEqual(decision, { allow: false, reason: "authorization_unavailable" }, `teacher with an undefined policy: ${JSON.stringify(decision)}`);
});
