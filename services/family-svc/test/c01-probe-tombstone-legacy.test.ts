/**
 * C01 verifier probe (round 0) — kept as a REGRESSION suite after fix round 1:
 * refutation attempts against "fail closed on expired, revoked, removed or
 * conflicting grants" for EVERY mounted family read. Fix round 1 closed every
 * case below (resolveTeacherLink / resolveGuardianSeat in lib/policy.ts, the
 * per-endpoint policies in routes/family-goals.ts); the shared matrix in
 * test/helpers/learner-read-matrix.ts carries the same principals on both the
 * owner connection and the app_runtime RLS role.
 *
 * The C01 matrix (test/helpers/learner-read-matrix.ts) proves the tombstone
 * rule for the CAREGIVER relationship: a REVOKED canonical
 * `learner_access_grants` row beside a stale ACCEPTED `learner_caregivers`
 * link is denied, because the resolver (lib/policy.ts, B11) tombstones the
 * relationship before the legacy bridge runs. This probe asks the same
 * question for the two paths that answer BEFORE the resolver runs:
 *
 *   1. `authorizeLearnerRead`'s teacher fast-path (`verifyTeacherAccess`)
 *      answers on the legacy `learner_teachers` row alone. A parent who
 *      REVOKED / SUSPENDED the teacher's canonical grant, or whose grant
 *      time-expired, must not leave the teacher reading reports, sessions,
 *      the learner record, IEP goals and the (clinical) IEP profile.
 *   2. `GET /api/family/iep-goals` and `GET /api/family/therapy-goals`
 *      (routes/family-goals.ts `getAccessibleLearnerIds`) list goals for every
 *      ACCEPTED legacy link with no canonical decision at all.
 *
 * Skipped without DATABASE_URL (repo skip-clean convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, type MatrixFixture } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

interface ProbeFixture extends MatrixFixture {
  teacherRevoked: string;
  teacherExpired: string;
  teacherSuspended: string;
}

let _shared: { app: any; db: any; fx: ProbeFixture } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function mountProbeApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  const { registerIepRoutes } = await import("../src/routes/iep.js");
  const { registerRecommendationRoutes } = await import("../src/routes/recommendations.js");
  const { registerRewardsRoutes } = await import("../src/routes/rewards.js");
  const { registerFamilyGoalsRoutes } = await import("../src/routes/family-goals.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await registerIepRoutes(app);
  await registerRecommendationRoutes(app);
  await registerRewardsRoutes(app);
  await registerFamilyGoalsRoutes(app);
  await app.ready();
  return app;
}

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${process.pid}-${++counter}`;

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, users, learnerTeachers, learnerAccessGrants } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  // seedMatrix seeds one IEP goal and one therapy goal, so both lists have
  // something to disclose.
  const base = await seedMatrix(db);

  const teacherWith = async (name: string, grant: { status: string; expiresAt?: Date | null }) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: base.tenantA, name, role: "TEACHER", email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    await db.insert(learnerTeachers).values({
      tenantId: base.tenantA,
      learnerId: base.learnerId,
      teacherEmail: u.email,
      teacherUserId: u.id,
      invitedBy: base.parentId,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
    await db.insert(learnerAccessGrants).values({
      tenantId: base.tenantA,
      learnerId: base.learnerId,
      grantedBy: base.parentId,
      userId: u.id,
      relationship: "parent_invited_teacher",
      invitationSource: "parent_invited",
      status: grant.status,
      expiresAt: grant.expiresAt ?? null,
      ...(grant.status === "REVOKED" ? { revokedAt: new Date(), revokedBy: base.parentId } : {}),
      ...(grant.status === "SUSPENDED" ? { suspendedAt: new Date() } : {}),
    } as any);
    return signJWT({ sub: u.id, tenantId: base.tenantA, role: "TEACHER", email: u.email }, "10m");
  };

  const fx: ProbeFixture = {
    ...base,
    teacherRevoked: await teacherWith("c01-probe-teacher-revoked", { status: "REVOKED" }),
    teacherExpired: await teacherWith("c01-probe-teacher-expired", { status: "ACCEPTED", expiresAt: new Date(Date.now() - 60_000) }),
    teacherSuspended: await teacherWith("c01-probe-teacher-suspended", { status: "SUSPENDED" }),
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

const READ_PATHS = (L: string) => [
  `/api/family/learners/${L}/reports`,
  `/api/family/learners/${L}/sessions`,
  `/api/family/learners/${L}/detail`,
  `/api/family/learners/${L}/activity`,
  `/api/family/iep/${L}/profile`,
  `/api/family/iep/${L}/progress`,
  `/api/family/recommendations/${L}`,
  `/api/family/learners/${L}/rewards`,
];

for (const [label, key, reason] of [
  ["REVOKED canonical teacher grant + stale ACCEPTED learner_teachers link", "teacherRevoked", "policy.denied_status_revoked"],
  ["time-expired canonical teacher grant + ACCEPTED learner_teachers link", "teacherExpired", "policy.denied_status_expired"],
  ["SUSPENDED canonical teacher grant + ACCEPTED learner_teachers link", "teacherSuspended", "policy.denied_status_suspended"],
] as const) {
  test(`teacher tombstone: ${label} is denied on every mounted read`, { skip: SKIP }, async () => {
    const { app, fx } = await bootstrap();
    const token = fx[key];
    for (const path of READ_PATHS(fx.learnerId)) {
      const res = await get(app, path, token);
      assert.equal(res.statusCode, 403, `${label}: ${path} must fail closed (got ${res.statusCode}: ${res.body})`);
      const body = res.json();
      for (const k of ["firstName", "functioningLevel", "hasIep", "goals", "accommodations"]) {
        assert.ok(!(k in body), `${label}: ${path} denial leaks ${k}`);
      }
    }
    // The structured reports-recs denial must name the canonical state, not "no grant".
    const detail = await get(app, `/api/family/learners/${fx.learnerId}/detail`, token);
    assert.deepEqual(detail.json(), { error: "Access denied", code: reason }, `${label}: /detail reason code`);
  });
}

test("co-parent: an ACCEPTED canonical `guardian` grant keeps the full learner read (preserve co-parent access)", { skip: SKIP }, async () => {
  // The retired union accepted ANY ACCEPTED learner_access_grants row, so a
  // co-parent holding the catalogue's `guardian` relationship could read. No
  // read policy action is `validFor: guardian` and the resolver's guardian
  // branch keys on learners.parent_id only, so the same co-parent now gets
  // policy.denied_no_grant everywhere.
  const { app, db, fx } = await bootstrap();
  const { users, learnerAccessGrants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const [u] = await db
    .insert(users)
    .values({ tenantId: fx.tenantA, name: "c01-probe-coparent", role: "PARENT", email: `${uniq("c01-coparent")}@test.local`, emailVerified: true } as any)
    .returning();
  await db.insert(learnerAccessGrants).values({
    tenantId: fx.tenantA,
    learnerId: fx.learnerId,
    grantedBy: fx.parentId,
    userId: u.id,
    relationship: "guardian",
    invitationSource: "parent_invited",
    status: "ACCEPTED",
  } as any);
  const token = await signJWT({ sub: u.id, tenantId: fx.tenantA, role: "PARENT", email: u.email }, "10m");
  const detail = await get(app, `/api/family/learners/${fx.learnerId}/detail`, token);
  assert.equal(detail.statusCode, 200, `guardian grant must read the learner record: ${detail.body}`);
  assert.equal(detail.json().functioningLevel, 2, "a guardian holds full authority (functioning level)");
  assert.equal((await get(app, `/api/family/learners/${fx.learnerId}/reports`, token)).statusCode, 200, "guardian grant reads reports");
});

test("family goal lists honour the canonical decision, not legacy-link existence", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const L = fx.learnerId;
  const listed = async (path: string, token: string) => {
    const res = await get(app, path, token);
    assert.equal(res.statusCode, 200, `${path}: ${res.body}`);
    return (res.json().goals as Array<{ learnerId: string }>).filter((g) => g.learnerId === L);
  };
  // Positive control: the owner sees the seeded IEP goal and therapy goal.
  assert.equal((await listed("/api/family/iep-goals", fx.principals.parent.token)).length, 1, "owner lists the IEP goal");
  assert.equal((await listed("/api/family/therapy-goals", fx.principals.parent.token)).length, 1, "owner lists the therapy goal");

  // Revoked canonical caregiver grant + stale ACCEPTED legacy link (matrix row 1).
  const revoked = fx.principals.revokedWithLegacy.token;
  assert.deepEqual(await listed("/api/family/iep-goals", revoked), [], "revoked caregiver must not list the learner's IEP goals");
  assert.deepEqual(await listed("/api/family/therapy-goals", revoked), [], "revoked caregiver must not list the learner's therapy goals");

  // Revoked canonical teacher grant + stale ACCEPTED legacy teacher link.
  assert.deepEqual(await listed("/api/family/iep-goals", fx.teacherRevoked), [], "revoked teacher must not list the learner's IEP goals");
  assert.deepEqual(await listed("/api/family/therapy-goals", fx.teacherRevoked), [], "revoked teacher must not list the learner's therapy goals");

  // Same-tenant stranger: nothing (control for the deny path).
  assert.deepEqual(await listed("/api/family/iep-goals", fx.principals.stranger.token), []);
});
