/**
 * A learner acting for themselves through tutor-svc's shared gate
 * (lib/scope.ts loadAuthorizedLearner), on real Postgres with real signed
 * tokens and the service's own auth hook. Skips without DATABASE_URL.
 *
 * The defect (2026-11-15): a learner signed in on the web with a PIN got
 * "You don't have permission to check these lessons" on the tutor page.
 * The web BFF mints {sub: learners.id, role: LEARNER, tenantId} with no
 * learnerId claim; identity-svc mints {sub: users.id, learnerId: learners.id}.
 * The canonical resolver knew only learners.userId === sub as "self", so
 * the web identity got 403 no_active_relationship on every route that goes
 * through the shared gate.
 *
 * Covered, with BOTH identities:
 *   - GET  /api/tutors/:tutor/availability?learnerId=   (the tutor page)
 *   - GET  /api/tutor/k-lessons/eligibility             (kindergarten)
 *   - POST /api/tutor/k-lessons/open                    (kindergarten Start, a write)
 *   - GET  /api/tutor/k-lessons/:sessionId/steps         (the opened lesson)
 *   - POST /api/ef/breakdown                            (a write)
 *   - GET  /api/ef/best-window/:learnerId               (a read)
 * Refusals: another learner in the same tenant, a learner in another
 * tenant (including a forged tenant claim), a non-learner role whose sub
 * equals the learners.id, a LEARNER with no tenant claim. A released
 * learner keeps self with both identities exactly as with users.id (the
 * gate never refused self for a released learner; no learner status
 * column exists to refuse an inactive one).
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

// The per-learner entitlement gate reads as "allowed" via the dev ungated
// switch (as b04-tutor-availability.test.ts does); entitlement denials have
// their own suites. This suite is about WHO may ask, not what is entitled.
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";

let app: FastifyInstance;
let h: any = null;

before(async () => {
  if (SKIP) return;
  const s: any = await import("@aivo/db");
  const sec: any = await import("@aivo/security");
  const { inArray } = await import("drizzle-orm");
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerTutorAvailabilityRoutes } = await import("../src/routes/tutorAvailability.js");
  const { registerKLessonRoutes } = await import("../src/routes/kLessons.js");
  const { readKLessonShellGate } = await import("../src/lib/k-lesson-shell-gates.js");
  const { registerEfRoutes } = await import("../src/routes/ef.js");
  await sec.initKeys();
  const { db, teardown } = await s.provisionTestDatabase();

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const parentA = randomUUID();
  const parentB = randomUUID();
  const teacher = randomUUID();
  // me / sibling / released in tenant A; elsewhere in tenant B.
  const row = { me: randomUUID(), sibling: randomUUID(), released: randomUUID(), elsewhere: randomUUID() };
  const usr = { me: randomUUID(), sibling: randomUUID(), released: randomUUID(), elsewhere: randomUUID() };
  await db.insert(s.tenants).values([
    { id: tenantA, name: "Self access A", slug: `sa-a-${tenantA.slice(0, 8)}` },
    { id: tenantB, name: "Self access B", slug: `sa-b-${tenantB.slice(0, 8)}` },
  ]);
  const user = (id: string, tenantId: string, role: string) => ({ id, tenantId, name: `Synthetic ${role}`, email: `${id}@t.test`, role });
  await db.insert(s.users).values([
    user(parentA, tenantA, "PARENT"),
    user(parentB, tenantB, "PARENT"),
    user(teacher, tenantA, "TEACHER"),
    { id: usr.me, tenantId: tenantA, name: "Kid me", role: "LEARNER" },
    { id: usr.sibling, tenantId: tenantA, name: "Kid sibling", role: "LEARNER" },
    { id: usr.released, tenantId: tenantA, name: "Kid released", role: "LEARNER" },
    { id: usr.elsewhere, tenantId: tenantB, name: "Kid elsewhere", role: "LEARNER" },
  ]);
  await db.insert(s.learners).values([
    { id: row.me, tenantId: tenantA, userId: usr.me, parentId: parentA, name: "Kid me", gradeLevel: "K" },
    { id: row.sibling, tenantId: tenantA, userId: usr.sibling, parentId: parentA, name: "Kid sibling", gradeLevel: "K" },
    {
      id: row.released,
      tenantId: tenantA,
      userId: usr.released,
      parentId: parentA,
      name: "Kid released",
      gradeLevel: "K",
      districtReleasedAt: new Date(Date.now() - 86_400_000),
    },
    { id: row.elsewhere, tenantId: tenantB, userId: usr.elsewhere, parentId: parentB, name: "Kid elsewhere", gradeLevel: "K" },
  ]);
  // A teacher with a live link to `me` — proves a non-learner role is judged
  // by its own relationship, never by a sub that happens to be a row id.
  await db.insert(s.learnerTeachers).values({
    tenantId: tenantA,
    learnerId: row.me,
    teacherUserId: teacher,
    teacherEmail: `${teacher}@t.test`,
    status: "ACCEPTED",
    acceptedAt: new Date(),
    invitedBy: parentA,
  });

  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerTutorAvailabilityRoutes(app, db);
  registerKLessonRoutes(app, db, {
    // A usable kindergarten profile (brain-svc is not running here).
    async fetchBrainContext() {
      return { state: "usable", context: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } } } as never;
    },
    // O3: kindergarten lessons inherit the lesson shell's gates. This suite is
    // about WHO may act for a learner, so the real gate runs with learning-svc
    // stubbed at the fetch boundary and answering "ready" (learning-svc is not
    // running here; unanswered, the gate reads "unavailable" and refuses).
    lessonShellGate: (input) =>
      readKLessonShellGate(db, input, {
        env: { LEARNING_SVC_URL: "http://learning-svc.self-access.test", NODE_ENV: "test" },
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({ learnerId: input.learnerId, readiness: { [input.tutorKey]: { readinessV2: { state: "ready", reasons: [] } } } }),
            { status: 200, headers: { "content-type": "application/json" } },
          )) as unknown as typeof fetch,
      }),
  });
  registerEfRoutes(app, db);
  await app.ready();

  const learnerIds = Object.values(row);
  const cleanup = async () => {
    const t = s as any;
    for (const table of [t.tutorKStepAnswers, t.tutorLearningPlans, t.tutorSessions, t.efTaskBreakdowns, t.efSessionOutcomes]) {
      if (table?.learnerId) await db.delete(table).where(inArray(table.learnerId, learnerIds)).catch(() => {});
    }
    await db.delete(s.learnerTeachers).where(inArray(s.learnerTeachers.learnerId, learnerIds));
    await db.delete(s.learners).where(inArray(s.learners.id, learnerIds)).catch(() => {});
    await db.delete(s.users).where(inArray(s.users.tenantId, [tenantA, tenantB])).catch(() => {});
    await db.delete(s.tenants).where(inArray(s.tenants.id, [tenantA, tenantB])).catch(() => {});
  };

  h = { db, s, sec, teardown, cleanup, tenantA, tenantB, parentA, teacher, row, usr };
});

after(async () => {
  if (!h) return;
  await app.close();
  try {
    await h.cleanup();
  } finally {
    await h.teardown();
  }
});

type Claims = { sub: string; role: string; tenantId?: string; learnerId?: string };

/** The web BFF's learner token (apps/web/src/lib/services/auth.ts): sub is
 *  the session's userId, which signInLearner sets to learners.id. */
const web = (who: "me" | "sibling" | "released" | "elsewhere", tenantId?: string): Claims => ({
  sub: h.row[who],
  role: "LEARNER",
  tenantId: tenantId ?? (who === "elsewhere" ? h.tenantB : h.tenantA),
});
/** identity-svc's learner token: sub = users.id, learnerId claim = row id. */
const identity = (who: "me" | "sibling" | "released" | "elsewhere", tenantId?: string): Claims => ({
  sub: h.usr[who],
  role: "LEARNER",
  tenantId: tenantId ?? (who === "elsewhere" ? h.tenantB : h.tenantA),
  learnerId: h.row[who],
});

async function call(caller: Claims, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const token = await h.sec.signJWT({ ...caller, token_use: "access", availableRoles: [caller.role] }, "5m");
  const res = await app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
}

const availability = (c: Claims, learnerId: string) => call(c, "GET", `/api/tutors/nova/availability?learnerId=${learnerId}`);
const kEligibility = (c: Claims, learnerId: string) => call(c, "GET", `/api/tutor/k-lessons/eligibility?learnerId=${learnerId}&tutorKey=nova`);
const kOpen = (c: Claims, learnerId: string) => call(c, "POST", "/api/tutor/k-lessons/open", { learnerId, tutorKey: "nova" });
const efBreakdown = (c: Claims, learnerId: string) =>
  call(c, "POST", "/api/ef/breakdown", { learnerId, taskId: `task-${randomUUID().slice(0, 8)}`, title: "Count to ten" });
const efBestWindow = (c: Claims, learnerId: string) => call(c, "GET", `/api/ef/best-window/${learnerId}`);

/** Every route this suite covers, as a refusal probe (no state is written
 *  by a refused call; the write probes assert that below). */
const ROUTES: Array<[string, (c: Claims, learnerId: string) => Promise<{ status: number; body: any }>]> = [
  ["availability", availability],
  ["k-lessons eligibility", kEligibility],
  ["k-lessons open", kOpen],
  ["ef breakdown", efBreakdown],
  ["ef best-window", efBestWindow],
];

describe("tutor-svc learner self-access through loadAuthorizedLearner (real Postgres)", { skip: SKIP }, () => {
  for (const [label, identityOf] of [
    ["web identity (sub = learners.id)", web],
    ["identity-svc token (sub = users.id + learnerId claim)", identity],
  ] as const) {
    it(`${label}: the tutor page's availability check answers for the learner's own row`, async () => {
      const r = await availability(identityOf("me"), h.row.me);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.tutorKey ?? "nova", "nova");
    });

    it(`${label}: kindergarten eligibility answers, and the kindergarten lesson opens`, async () => {
      const e = await kEligibility(identityOf("me"), h.row.me);
      assert.equal(e.status, 200, JSON.stringify(e.body));
      assert.equal(e.body.planningBand, "K");
      assert.equal(e.body.eligible, true, JSON.stringify(e.body));
      const o = await kOpen(identityOf("me"), h.row.me);
      assert.equal(o.status, 200, JSON.stringify(o.body));
      assert.equal(o.body.contract, "k-lesson/1");
      assert.ok(Array.isArray(o.body.steps) && o.body.steps.length > 0);
      const { eq } = await import("drizzle-orm");
      const [session] = await h.db.select().from(h.s.tutorSessions).where(eq(h.s.tutorSessions.id, o.body.sessionId));
      assert.equal(session?.learnerId, h.row.me, "the session belongs to the learner who opened it");
      // The lesson that Start opened is then readable by its learner, and by
      // no other learner.
      const stepsUrl = `/api/tutor/k-lessons/${o.body.sessionId}/steps`;
      const steps = await call(identityOf("me"), "GET", stepsUrl);
      assert.equal(steps.status, 200, JSON.stringify(steps.body));
      const other = await call(identityOf("sibling"), "GET", stepsUrl);
      assert.equal(other.status, 403);
      assert.equal(other.body.code, "no_active_relationship");
    });

    it(`${label}: the kindergarten lesson Start opened can be worked through and finished by its learner only`, async () => {
      const o = await kOpen(identityOf("me"), h.row.me);
      assert.equal(o.status, 200, JSON.stringify(o.body));
      const stepId = o.body.firstStepId;
      assert.ok(typeof stepId === "string" && stepId.length > 0, JSON.stringify(o.body));
      const skipUrl = `/api/tutor/k-lessons/${o.body.sessionId}/steps/${stepId}/skip`;
      const completeUrl = `/api/tutor/k-lessons/${o.body.sessionId}/complete`;
      // Another learner in the tenant can neither step through nor finish it.
      const otherSkip = await call(identityOf("sibling"), "POST", skipUrl, {});
      assert.equal(otherSkip.status, 403, JSON.stringify(otherSkip.body));
      assert.equal(otherSkip.body.code, "no_active_relationship");
      const otherComplete = await call(identityOf("sibling"), "POST", completeUrl, {});
      assert.equal(otherComplete.status, 403, JSON.stringify(otherComplete.body));
      const { eq } = await import("drizzle-orm");
      const untouched = await h.db.select().from(h.s.tutorKStepAnswers).where(eq(h.s.tutorKStepAnswers.sessionId, o.body.sessionId));
      assert.equal(untouched.length, 0, "a refused learner wrote nothing");
      // The learner who opened it moves on and finishes it.
      const skip = await call(identityOf("me"), "POST", skipUrl, {});
      assert.equal(skip.status, 200, JSON.stringify(skip.body));
      const done = await call(identityOf("me"), "POST", completeUrl, {});
      assert.equal(done.status, 200, JSON.stringify(done.body));
      assert.equal(done.body.status, "completed");
      const [session] = await h.db.select().from(h.s.tutorSessions).where(eq(h.s.tutorSessions.id, o.body.sessionId));
      assert.ok(session?.completedAt, "the session is closed");
    });

    it(`${label}: an EF write and read land on the learner's own row`, async () => {
      const w = await efBreakdown(identityOf("me"), h.row.me);
      assert.equal(w.status, 201, JSON.stringify(w.body));
      assert.equal(w.body.learnerId, h.row.me);
      const r = await efBestWindow(identityOf("me"), h.row.me);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.learnerId, h.row.me);
    });

    it(`${label}: a released learner keeps self, as with the users.id identity`, async () => {
      for (const [name, fn] of ROUTES.filter(([n]) => n !== "k-lessons open")) {
        const r = await fn(identityOf("released"), h.row.released);
        assert.ok(r.status < 300, `${name}: ${r.status} ${JSON.stringify(r.body)}`);
      }
    });

    it(`${label}: refused for another learner in the same tenant, and nothing is written`, async () => {
      const { eq } = await import("drizzle-orm");
      const before = await h.db.select().from(h.s.tutorSessions).where(eq(h.s.tutorSessions.learnerId, h.row.sibling));
      const beforeEf = await h.db.select().from(h.s.efTaskBreakdowns).where(eq(h.s.efTaskBreakdowns.learnerId, h.row.sibling));
      for (const [name, fn] of ROUTES) {
        const r = await fn(identityOf("me"), h.row.sibling);
        assert.equal(r.status, 403, `${name}: ${JSON.stringify(r.body)}`);
        assert.equal(r.body.code, "no_active_relationship", name);
      }
      const after = await h.db.select().from(h.s.tutorSessions).where(eq(h.s.tutorSessions.learnerId, h.row.sibling));
      const afterEf = await h.db.select().from(h.s.efTaskBreakdowns).where(eq(h.s.efTaskBreakdowns.learnerId, h.row.sibling));
      assert.equal(after.length, before.length);
      assert.equal(afterEf.length, beforeEf.length);
    });

    it(`${label}: refused for a learner in another tenant`, async () => {
      for (const [name, fn] of ROUTES) {
        // tenant-A learner naming tenant B's learner
        const r = await fn(identityOf("me"), h.row.elsewhere);
        assert.equal(r.status, 403, name);
        assert.equal(r.body.code, "cross_tenant_denied", name);
        // tenant-B learner whose token claims tenant A, naming their own row
        const forged = await fn(identityOf("elsewhere", h.tenantA), h.row.elsewhere);
        assert.equal(forged.status, 403, `${name} forged tenant`);
        assert.equal(forged.body.code, "cross_tenant_denied", `${name} forged tenant`);
        // tenant-B learner naming a tenant-A learner
        const across = await fn(identityOf("elsewhere"), h.row.me);
        assert.equal(across.status, 403, `${name} across`);
      }
    });

    it(`${label}: refused without a tenant claim`, async () => {
      const { tenantId: _drop, ...noTenant } = identityOf("me");
      const r = await availability(noTenant as Claims, h.row.me);
      assert.equal(r.status, 403);
      assert.equal(r.body.code, "cross_tenant_denied");
    });
  }

  it("a LEARNER token whose learnerId claim names the row but whose subject is another account is refused", async () => {
    // The claim is not an input to the self rule: only the token's subject
    // can name the learner (security review, 2026-11-15). The sibling's own
    // users.id with a claim pointing at `me` must not act as `me` either.
    for (const caller of [
      { sub: randomUUID(), role: "LEARNER", tenantId: h.tenantA, learnerId: h.row.me },
      { sub: h.usr.sibling, role: "LEARNER", tenantId: h.tenantA, learnerId: h.row.me },
      { sub: h.row.sibling, role: "LEARNER", tenantId: h.tenantA, learnerId: h.row.me },
    ]) {
      for (const [name, fn] of ROUTES) {
        const r = await fn(caller, h.row.me);
        assert.equal(r.status, 403, `${name}: ${JSON.stringify(r.body)}`);
        assert.equal(r.body.code, "no_active_relationship", name);
      }
    }
  });

  it("a non-learner role whose sub (or learnerId claim) is the learners.id is refused", async () => {
    for (const role of ["PARENT", "CAREGIVER", "THERAPIST", "SCHOOL_ADMIN", "SPED_LEAD"]) {
      for (const caller of [
        { sub: h.row.me, role, tenantId: h.tenantA },
        { sub: randomUUID(), role, tenantId: h.tenantA, learnerId: h.row.me },
      ]) {
        for (const [name, fn] of ROUTES) {
          const r = await fn(caller, h.row.me);
          assert.equal(r.status, 403, `${role} ${name}: ${JSON.stringify(r.body)}`);
        }
      }
    }
    // A district admin with such a sub still needs its audited reason.
    const r = await availability({ sub: h.row.me, role: "DISTRICT_ADMIN", tenantId: h.tenantA }, h.row.me);
    assert.equal(r.status, 403);
    assert.equal(r.body.code, "admin_requires_reason");
  });

  it("other roles are unchanged: the linked teacher reads, a teacher token with sub = learners.id is not that teacher", async () => {
    const linked = await availability({ sub: h.teacher, role: "TEACHER", tenantId: h.tenantA }, h.row.me);
    assert.equal(linked.status, 200, JSON.stringify(linked.body));
    const parent = await availability({ sub: h.parentA, role: "PARENT", tenantId: h.tenantA }, h.row.me);
    assert.equal(parent.status, 200, JSON.stringify(parent.body));
    const impostor = await availability({ sub: h.row.me, role: "TEACHER", tenantId: h.tenantA }, h.row.me);
    assert.equal(impostor.status, 403);
    assert.equal(impostor.body.code, "no_active_relationship");
  });
});
