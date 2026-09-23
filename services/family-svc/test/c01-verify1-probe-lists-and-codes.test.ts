/**
 * C01 verifier probe (round 1) — refutation attempts against "fail closed on
 * expired, revoked or conflicting grants" for the LIST surfaces a restricted
 * adult reads, and against the denial-reason contract the web layer relies on.
 *
 * Fix round 1 closed the per-learner reads for the teacher relationship
 * (resolveTeacherLink) and the goal lists (listReadableLearnerIds). This probe
 * asks the same question of the roster / caseload surfaces that still gate on
 * ACCEPTED legacy-link EXISTENCE (lib/teacher-roster.ts, routes/therapist.ts
 * caseload()/caseloadIds()) and of the boolean-gated routes that still answer
 * `{ error: "Access denied" }` with no `policy.*` code.
 *
 * The state used first is the one the product itself produces: a canonical
 * grant whose `expires_at` has passed while the legacy collaboration link is
 * still ACCEPTED (nothing reconciles the legacy row on time-expiry; only the
 * explicit /revoke and /suspend transitions do). The revoked variant is the
 * conflicting-store state the audit names explicitly and the matrix pins for
 * the caregiver relationship.
 *
 * Skipped without DATABASE_URL (repo skip-clean convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, type MatrixFixture } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

interface ProbeFixture extends MatrixFixture {
  therapistExpired: string;
  therapistRevoked: string;
}

let _shared: { app: any; db: any; fx: ProbeFixture } | null = null;
let _teardown: (() => Promise<void>) | null = null;

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${process.pid}-${++counter}`;

async function mountProbeApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  const { registerIepRoutes } = await import("../src/routes/iep.js");
  const { registerRecommendationRoutes } = await import("../src/routes/recommendations.js");
  const { registerRewardsRoutes } = await import("../src/routes/rewards.js");
  const { registerObservationRoutes } = await import("../src/routes/observations.js");
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await registerIepRoutes(app);
  await registerRecommendationRoutes(app);
  await registerRewardsRoutes(app);
  await registerObservationRoutes(app);
  await registerTeacherRoutes(app);
  await registerTherapistRoutes(app);
  await app.ready();
  return app;
}

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, users, learnerTherapists, learnerAccessGrants, accessGrantPermissions, therapySessions } =
    await import("@aivo/db");
  const { initKeys, signJWT, defaultPermissionsForRelationship, getLearnerPermission } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const base = await seedMatrix(db);

  // One REAL therapy session so the caseload session surfaces have something
  // clinical to disclose.
  await db.insert(therapySessions).values({
    tenantId: base.tenantA,
    learnerId: base.learnerId,
    sessionDate: new Date(Date.now() - 3_600_000),
    notes: "Articulation drill — /r/ in initial position",
  } as any);

  // Therapist tombstones: ACCEPTED legacy learner_therapists link beside a
  // canonical parent_invited_therapist grant that is time-expired (product
  // state) or REVOKED (conflicting-store state). The grant carries the
  // catalogue defaults so the ONLY thing wrong with it is its status/expiry.
  const therapistWith = async (name: string, grant: { status: string; expiresAt?: Date | null }) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: base.tenantA, name, role: "THERAPIST", email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    await db.insert(learnerTherapists).values({
      tenantId: base.tenantA,
      learnerId: base.learnerId,
      therapistEmail: u.email,
      therapistUserId: u.id,
      invitedBy: base.parentId,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
    const [g] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId: base.tenantA,
        learnerId: base.learnerId,
        grantedBy: base.parentId,
        userId: u.id,
        relationship: "parent_invited_therapist",
        invitationSource: "parent_invited",
        status: grant.status,
        expiresAt: grant.expiresAt ?? null,
        ...(grant.status === "REVOKED" ? { revokedAt: new Date(), revokedBy: base.parentId } : {}),
      } as any)
      .returning();
    for (const key of defaultPermissionsForRelationship("parent_invited_therapist")) {
      await db.insert(accessGrantPermissions).values({
        grantId: g.id,
        permissionKey: key,
        sensitiveCategory: getLearnerPermission(key)?.sensitive ?? null,
        grantedBy: base.parentId,
      } as any);
    }
    return signJWT({ sub: u.id, tenantId: base.tenantA, role: "THERAPIST", email: u.email }, "10m");
  };

  const fx: ProbeFixture = {
    ...base,
    therapistExpired: await therapistWith("c01v1-therapist-expired", { status: "ACCEPTED", expiresAt: new Date(Date.now() - 60_000) }),
    therapistRevoked: await therapistWith("c01v1-therapist-revoked", { status: "REVOKED" }),
  };
  const app = await mountProbeApp(db);
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

/**
 * The learner must not appear ANYWHERE in a list body the tombstoned reader
 * receives. Soft-collected so one run names EVERY leaking surface.
 */
function notListed(leaks: string[], res: any, learnerId: string, label: string) {
  if (res.statusCode !== 200) {
    leaks.push(`${label}: expected the list to answer 200, got ${res.statusCode}: ${res.body.slice(0, 200)}`);
    return;
  }
  if (String(res.body).includes(learnerId)) {
    leaks.push(`${label}: an ended relationship still lists the learner: ${res.body.slice(0, 300)}`);
  }
}
function assertNoLeaks(leaks: string[], label: string) {
  assert.equal(leaks.length, 0, `${label}: ${leaks.length} surface(s) leak:\n  - ${leaks.join("\n  - ")}`);
}

for (const [label, key, reason] of [
  ["time-expired canonical teacher grant + ACCEPTED learner_teachers link", "teacherExpired", "policy.denied_status_expired"],
  ["REVOKED canonical teacher grant + stale ACCEPTED learner_teachers link", "teacherRevoked", "policy.denied_status_revoked"],
] as const) {
  test(`teacher roster surfaces: ${label} must not list the learner`, { skip: SKIP }, async () => {
    const { app, fx } = await bootstrap();
    const token = fx.principals[key].token;
    const L = fx.learnerId;
    // Control: the per-learner read is closed with the canonical reason (fix round 1).
    const detail = await get(app, `/api/family/learners/${L}/detail`, token);
    assert.deepEqual(detail.json(), { error: "Access denied", code: reason }, `${label}: /detail control`);
    // The roster surfaces gate on ACCEPTED learner_teachers existence only
    // (lib/teacher-roster.ts:115) and disclose name, hasIep, goalsCount and
    // mastery for every listed learner.
    const leaks: string[] = [];
    notListed(leaks, await get(app, "/api/family/teacher/students", token), L, "GET /api/family/teacher/students");
    notListed(leaks, await get(app, "/api/family/teacher/reports", token), L, "GET /api/family/teacher/reports");
    notListed(leaks, await get(app, "/api/family/teacher/gradebook", token), L, "GET /api/family/teacher/gradebook");
    notListed(leaks, await get(app, "/api/family/teacher/calendar", token), L, "GET /api/family/teacher/calendar");
    assertNoLeaks(leaks, label);
  });
}

for (const [label, key, reason] of [
  ["time-expired canonical therapist grant + ACCEPTED learner_therapists link", "therapistExpired", "policy.denied_status_expired"],
  ["REVOKED canonical therapist grant + stale ACCEPTED learner_therapists link", "therapistRevoked", "policy.denied_status_revoked"],
] as const) {
  test(`therapist caseload surfaces: ${label} must not list the learner or their sessions`, { skip: SKIP }, async () => {
    const { app, fx } = await bootstrap();
    const token = fx[key];
    const L = fx.learnerId;
    // Control: the resolver's B11 tombstone closes the per-learner read.
    const sessions = await get(app, `/api/family/learners/${L}/sessions`, token);
    assert.deepEqual(sessions.json(), { error: "Access denied", code: reason }, `${label}: /sessions control`);
    const goals = await get(app, `/api/family/therapist/goals/${L}`, token);
    assert.deepEqual(goals.json(), { error: "Access denied", code: reason }, `${label}: /therapist/goals control`);
    // The caseload surfaces gate on ACCEPTED learner_therapists existence only
    // (routes/therapist.ts caseload()/caseloadIds()).
    const leaks: string[] = [];
    notListed(leaks, await get(app, "/api/family/therapist/caseload", token), L, "GET /api/family/therapist/caseload");
    notListed(leaks, await get(app, "/api/family/therapist/sessions", token), L, "GET /api/family/therapist/sessions (clinical)");
    notListed(leaks, await get(app, "/api/family/therapist/reports", token), L, "GET /api/family/therapist/reports");
    const notes = await get(app, `/api/family/therapist/session-notes?learnerId=${L}`, token);
    if (notes.statusCode !== 403) {
      leaks.push(`GET /api/family/therapist/session-notes?learnerId must fail closed (got ${notes.statusCode}: ${notes.body.slice(0, 200)})`);
    }
    assertNoLeaks(leaks, label);
  });
}

test("boolean-gated reads carry the canonical denial reason the web contract depends on", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const L = fx.learnerId;
  const expired = fx.principals.expiredGrant.token;
  // reports-recs (structured) is the reference: the expired caregiver's
  // denial names the canonical state.
  assert.deepEqual((await get(app, `/api/family/learners/${L}/reports`, expired)).json(), { error: "Access denied", code: "policy.denied_status_expired" });
  // apps/web getIEPForLearner / listRecommendations / getRewards read THESE
  // routes and can only tell "access expired" from "no relationship yet" by
  // `code` (transport.ts → error.details.policy → isAuthoritativePolicyDenial).
  for (const path of [
    `/api/family/iep/${L}/progress`,
    `/api/family/iep/${L}/profile`,
    `/api/family/recommendations/${L}`,
    `/api/family/learners/${L}/rewards`,
    `/api/family/observations?learnerId=${L}`,
  ]) {
    const res = await get(app, path, expired);
    assert.equal(res.statusCode, 403, `${path}: ${res.body}`);
    assert.deepEqual(res.json(), { error: "Access denied", code: "policy.denied_status_expired" }, `${path}: denial must carry the policy reason`);
  }
});
