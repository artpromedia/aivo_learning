/**
 * Audit A01 / slice C01 — verification round 5 probe (this run's verify-2).
 * Drives the shared matrix principals (test/helpers/learner-read-matrix.ts)
 * against mounted family reads the fix rounds never inventoried, plus two
 * grant-state reads:
 *
 *   1. GET /api/family/learners/:learnerId/holiday-plans, /:planId and
 *      /holiday-plans/eligibility (routes/holiday-plans.ts `readContext`) —
 *      the reader gate is `owns || role ∈ {PLATFORM_ADMIN, CAREGIVER}`: a
 *      ROLE claim, no relationship, no grant key, no tombstone, no tenant.
 *      A same-tenant stranger, a cross-tenant stranger, a zero-permission /
 *      expired / revoked caregiver all read the learner's plan (dates,
 *      preferences, subjects, rationale, school-break calendar).
 *   2. The same routes answer 404 "Learner not found" for an unknown learner
 *      id and 200 for a real one to a principal with no relationship — an
 *      existence clue.
 *   3. resolveEffectivePermissions (GET /api/access/learner/:id/effective —
 *      the web's resolveParentLearnerAccess co-parent path) reports a
 *      time-expired ACCEPTED `guardian` grant as ACCEPTED with its permission
 *      keys — the per-learner reads deny it (`policy.denied_status_expired`).
 *   4. POST /api/family/task-requests answers 404 for an unknown learner and
 *      403 `policy.denied_no_grant` for a real one to a same-tenant stranger.
 *
 * Soft-collected so one run names every surface. Skipped without
 * DATABASE_URL (repo convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, type MatrixFixture, type Principal } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

process.env.AIVO_FEATURE_HOLIDAY_PLANS ??= "true";
const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture; planId: string; crossStranger: Principal } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, users, holidayLearningPlans, holidayLearningPlanItems, holidayLearningPreferences } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const fx = await seedMatrix(db);

  // A holiday plan with one activity and the parent's preferences — the
  // learner's private learning plan.
  const [plan] = await db
    .insert(holidayLearningPlans)
    .values({
      tenantId: fx.tenantA,
      learnerId: fx.learnerId,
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
    planId: plan.id,
    plannedDate: "2026-12-22",
    orderIndex: 0,
    subject: "Reading",
    activityType: "practice",
    minutes: 30,
    rationale: "Decoding practice on grade-level text",
    status: "planned",
  } as any);
  await db.insert(holidayLearningPreferences).values({
    learnerId: fx.learnerId,
    tenantId: fx.tenantA,
    parentId: fx.parentId,
    timezone: "America/Chicago",
    maxMinutesPerDay: 30,
    subjectPriorities: { emphasize: ["Reading"], exclude: ["Science"] },
  } as any);

  // A CAREGIVER-role user in ANOTHER tenant with no relationship at all.
  const [cross] = await db
    .insert(users)
    .values({ tenantId: fx.tenantB, name: "c01-cross-stranger", role: "CAREGIVER", email: `c01-cross-stranger-${Date.now()}-${process.pid}@test.local`, emailVerified: true } as any)
    .returning();
  const crossStranger: Principal = {
    label: "cross-tenant stranger (CAREGIVER role, no relationship)",
    token: await signJWT({ sub: cross.id, tenantId: fx.tenantB, role: "CAREGIVER", email: cross.email }, "10m"),
  };

  const Fastify = (await import("fastify")).default;
  const { registerHolidayPlanRoutes } = await import("../src/routes/holiday-plans.js");
  const { registerTaskRequestRoutes } = await import("../src/routes/task-requests.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerHolidayPlanRoutes(app);
  await registerTaskRequestRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx, planId: String(plan.id), crossStranger };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

const PLAN_STRINGS = ["Winter break", "Decoding practice", "Reading", "2026-12-21", "emphasizeSubjects", "readOnly"];

test("holiday-plan reads: a CAREGIVER-role principal with no live relationship must not read the learner's plan", { skip: SKIP }, async () => {
  const { app, fx, planId, crossStranger } = await bootstrap();
  const p = fx.principals;
  const L = fx.learnerId;
  const paths = [
    `/api/family/learners/${L}/holiday-plans`,
    `/api/family/learners/${L}/holiday-plans/${planId}`,
    `/api/family/learners/${L}/holiday-plans/eligibility`,
  ];
  const closed: Principal[] = [p.stranger, crossStranger, p.zeroGrant, p.expiredGrant, p.revokedWithLegacy, p.removedLegacy];
  const failures: string[] = [];
  for (const principal of closed) {
    for (const path of paths) {
      const res = await get(app, path, principal.token);
      if (res.statusCode !== 403) {
        failures.push(`${principal.label} on ${path} → ${res.statusCode} ${String(res.body).slice(0, 160)}`);
        continue;
      }
      for (const s of PLAN_STRINGS) {
        if (String(res.body).includes(s)) failures.push(`${principal.label} on ${path}: denial body carries "${s}"`);
      }
    }
  }
  // Positive controls: the parent-owner reads the full plan; a full-support
  // caregiver (canonical grant with the assignments/dashboard keys) reads it read-only.
  const parent = await get(app, paths[1], p.parent.token);
  assert.equal(parent.statusCode, 200, `parent: ${parent.body}`);
  assert.equal(parent.json().readOnly, false);
  assert.equal(parent.json().preferences?.emphasizeSubjects?.[0], "Reading");
  const full = await get(app, paths[0], p.fullSupport.token);
  assert.equal(full.statusCode, 200, `full-support caregiver: ${full.body}`);
  assert.equal(full.json().readOnly, true);
  assert.deepEqual(failures, [], `holiday-plan reads decide on the CAREGIVER role claim alone:\n${failures.join("\n")}`);
});

test("holiday-plan reads: a stranger's denial for the real learner equals the denial for an unknown learner id", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const ghost = "00000000-0000-4000-8000-00000000c005";
  const failures: string[] = [];
  for (const principal of [fx.principals.stranger, fx.principals.removedLegacy]) {
    for (const suffix of ["holiday-plans", "holiday-plans/eligibility"]) {
      const real = await get(app, `/api/family/learners/${fx.learnerId}/${suffix}`, principal.token);
      const fake = await get(app, `/api/family/learners/${ghost}/${suffix}`, principal.token);
      if (real.statusCode !== fake.statusCode || real.body !== fake.body) {
        failures.push(`${principal.label} on ${suffix}: real → ${real.statusCode} ${String(real.body).slice(0, 80)} | unknown → ${fake.statusCode} ${String(fake.body).slice(0, 80)}`);
      }
    }
  }
  assert.deepEqual(failures, [], `existence clue:\n${failures.join("\n")}`);
});

test("effective permissions: a time-expired ACCEPTED guardian grant is not reported as an ACCEPTED grant", { skip: SKIP }, async () => {
  const { db, fx } = await bootstrap();
  const { users, learnerAccessGrants, accessGrantPermissions } = await import("@aivo/db");
  const { resolveEffectivePermissions } = await import("../src/lib/policy.js");
  const { authorizeLearnerRead, LEARNER_DETAIL_READ } = await import("../src/lib/learner-read-access.js");
  const [co] = await db
    .insert(users)
    .values({ tenantId: fx.tenantA, name: "c01-coparent-expired", role: "PARENT", email: `c01-coparent-expired-${Date.now()}-${process.pid}@test.local`, emailVerified: true } as any)
    .returning();
  const [grant] = await db
    .insert(learnerAccessGrants)
    .values({
      tenantId: fx.tenantA,
      learnerId: fx.learnerId,
      grantedBy: fx.parentId,
      userId: co.id,
      relationship: "guardian",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      expiresAt: new Date(Date.now() - 60_000),
    } as any)
    .returning();
  await db.insert(accessGrantPermissions).values({ grantId: grant.id, permissionKey: "caregiver.dashboard.view", grantedBy: fx.parentId } as any);

  const claims = { sub: String(co.id), tenantId: fx.tenantA, role: "PARENT" };
  // The per-learner decision denies the expired seat…
  const decision = await authorizeLearnerRead(db, claims, fx.learnerId, LEARNER_DETAIL_READ);
  assert.deepEqual(decision, { allow: false, reason: "policy.denied_status_expired" });
  // …so the effective-permissions wire (what the web's resolveParentLearnerAccess
  // and the "what can this person currently do?" pane read) must not present
  // the same grant as ACCEPTED with live permission keys.
  const eff = await resolveEffectivePermissions(db, claims, fx.learnerId);
  const guardian = eff.grants.filter((g) => g.relationship === "guardian");
  assert.ok(
    !guardian.some((g) => g.status === "ACCEPTED"),
    `an expired guardian grant is reported as ACCEPTED: ${JSON.stringify(guardian)}`,
  );
});

test("task-request create: a same-tenant stranger cannot tell a real learner id from an unknown one", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const ghost = "00000000-0000-4000-8000-00000000c006";
  const recipient = fx.parentId;
  const post = (learnerId: string) =>
    app.inject({
      method: "POST",
      url: "/api/family/task-requests",
      headers: { authorization: `Bearer ${fx.principals.stranger.token}` },
      payload: { kind: "observation_requested", learnerId, recipientUserId: recipient, note: "probe" },
    });
  const real = await post(fx.learnerId);
  const fake = await post(ghost);
  assert.ok(real.statusCode >= 400 && fake.statusCode >= 400, `${real.statusCode} / ${fake.statusCode}`);
  assert.equal(real.statusCode, fake.statusCode, `status reveals existence: real → ${real.statusCode} ${real.body} | unknown → ${fake.statusCode} ${fake.body}`);
});
