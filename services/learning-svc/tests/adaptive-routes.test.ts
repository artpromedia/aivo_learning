/**
 * Adaptive-learning read APIs — DB-backed integration tests.
 *
 * Proves against a real Postgres (same harness as lesson-shell.test.ts):
 *   1. adaptation-explainability returns the persisted events newest first
 *      with all audience summaries, and clamps limit into [1, 100];
 *   2. progress-to-grade-level aggregates mastery evidence per subject by
 *      each skill's LATEST outcome, computes gapBands from the alignment
 *      bands via @aivo/scoring, and carries the latest target standard;
 *   3. access-plan resolves the CURRENT plan live through planAdaptiveLesson
 *      (targets + accessPlan + scaffoldRung + prerequisiteBridge +
 *      curriculumTarget) and answers 422 when the grade is unresolvable;
 *      D-C: it resolves with the governing profile exactly as prepare does
 *      (its access plan equals the persisted plan prepare served) and fails
 *      closed (503 unreadable profile, 409 withdrawn authority);
 *   4. all three routes are learner-scoped: a stranger tenant's token and an
 *      unknown learner both get 404 not_found (B03 — no existence oracle).
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

/** Seed a family with an approved brain, completed baseline and a premium subscription (copy of the lesson-shell pattern). */
async function seedFamily(
  opts: { brain?: "approved" | "none"; baseline?: boolean } = {},
): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const brain = opts.brain ?? "approved";
  const baseline = opts.baseline ?? true;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  const [t] = await db.insert(tenants).values({ name: `adaptive-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Adaptive Parent", email: `adaptive-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Ada Adaptive", email: `adaptive-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Ada Adaptive", gradeLevel: "3" } as any)
    .returning();

  if (brain !== "none") {
    await db.insert(brainStates).values({
      tenantId: t.id,
      learnerId: learner.id,
      masteryLevels: { math: 0.62 },
      functioningLevelProfile: { level: "STANDARD" },
      activeAccommodations: [],
      curriculumAlignment: { grade_band: "3" },
      approvalStatus: "approved",
      version: 1,
    } as any);
  }
  if (baseline) {
    await db.insert(learnerProfiles).values({
      learnerId: learner.id,
      tenantId: t.id,
      thetaPlacement: 0.1,
      subjectThetas: { math: 0.1 },
    } as any);
  }
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);

  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function get(fam: Family, path: string, token?: string) {
  const res = await app.inject({
    method: "GET",
    url: path,
    headers: { authorization: `Bearer ${token ?? fam.parentToken}` },
  });
  return { status: res.statusCode, body: res.json() };
}

/** Insert explainability events with deterministic, distinct createdAt. */
async function seedExplainability(fam: Family, count: number) {
  const { adaptiveExplainabilityEvents } = await import("@aivo/db");
  const base = Date.now() - 60_000;
  const values = Array.from({ length: count }, (_, i) => ({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    lessonSessionId: i === 0 ? null : randomUUID(),
    decision: `decision-${i}`,
    reason: `reason-${i}`,
    evidenceSources: [{ source: "lesson", detail: `event ${i}` }],
    confidence: 0.5 + i * 0.1,
    learnerFacingSummary: `learner ${i}`,
    parentFacingSummary: `parent ${i}`,
    teacherFacingSummary: `teacher ${i}`,
    createdAt: new Date(base + i * 1000), // i = count-1 is the newest
  }));
  await db.insert(adaptiveExplainabilityEvents).values(values);
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("adaptation-explainability: newest first, full shape, limit clamped 1..100", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await seedExplainability(fam, 3);

  const { status, body } = await get(fam, `/api/learning/learners/${fam.learnerId}/adaptation-explainability`);
  assert.equal(status, 200);
  assert.equal(body.learnerId, fam.learnerId);
  assert.equal(body.events.length, 3);
  assert.deepEqual(body.events.map((e: any) => e.decision), ["decision-2", "decision-1", "decision-0"], "newest first");
  const e = body.events[0];
  assert.ok(e.id);
  assert.equal(e.parentFacingSummary, "parent 2");
  assert.equal(e.teacherFacingSummary, "teacher 2");
  assert.equal(e.learnerFacingSummary, "learner 2");
  assert.ok(typeof e.confidence === "number");
  assert.ok(typeof e.createdAt === "string" && !Number.isNaN(Date.parse(e.createdAt)));
  assert.ok("lessonSessionId" in e);
  assert.equal(body.events[2].lessonSessionId, null, "session-less events carry null");
  assert.ok(!("reason" in e) || e.reason === undefined, "internal reason column is not exposed");

  // limit honored…
  const limited = await get(fam, `/api/learning/learners/${fam.learnerId}/adaptation-explainability?limit=2`);
  assert.equal(limited.body.events.length, 2);
  assert.equal(limited.body.events[0].decision, "decision-2");
  // …clamped low (0 → 1)…
  const low = await get(fam, `/api/learning/learners/${fam.learnerId}/adaptation-explainability?limit=0`);
  assert.equal(low.status, 200);
  assert.equal(low.body.events.length, 1);
  // …clamped high (100000 → 100, still 200)…
  const high = await get(fam, `/api/learning/learners/${fam.learnerId}/adaptation-explainability?limit=100000`);
  assert.equal(high.status, 200);
  assert.equal(high.body.events.length, 3);
  // …and non-numeric falls back to the default.
  const junk = await get(fam, `/api/learning/learners/${fam.learnerId}/adaptation-explainability?limit=abc`);
  assert.equal(junk.status, 200);
  assert.equal(junk.body.events.length, 3);
});

test("progress-to-grade-level: latest-outcome aggregates, gapBands, latest target standard", { skip: SKIP }, async () => {
  const { learners, adaptiveMasteryEvidence, adaptiveLessonPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily();
  // Enrolled grade 3; global delivery grade 2; math specifically at grade 1.
  await db
    .update(learners)
    .set({ curriculumAlignment: { grade_band: "3", delivery_level: "2", delivery_levels: { math: "1" } } })
    .where(eq(learners.id, fam.learnerId));

  const sessionId = randomUUID();
  const t0 = Date.now() - 120_000;
  await db.insert(adaptiveMasteryEvidence).values([
    // m2 was emerging first, then mastered_with_support — must count ONCE, in its latest bucket.
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId, subjectKey: "math", skillId: "math.m2", supportLevel: 2, attempted: 4, correct: 1, outcome: "emerging", createdAt: new Date(t0) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId, subjectKey: "math", skillId: "math.m1", standardCode: "AIVO.MATH.3.NF.2", targetGrade: "3", supportLevel: 1, attempted: 5, correct: 5, outcome: "mastered_independent", createdAt: new Date(t0 + 1000) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId, subjectKey: "math", skillId: "math.m2", standardCode: "AIVO.MATH.3.NF.2", targetGrade: "3", supportLevel: 2, attempted: 5, correct: 4, outcome: "mastered_with_support", createdAt: new Date(t0 + 2000) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId, subjectKey: "math", skillId: "math.m3", supportLevel: 2, attempted: 4, correct: 1, outcome: "prerequisite_gap", createdAt: new Date(t0 + 3000) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId, subjectKey: "reading", skillId: "reading.r1", supportLevel: 1, attempted: 3, correct: 2, outcome: "emerging", createdAt: new Date(t0 + 4000) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId, subjectKey: "reading", skillId: "reading.r2", supportLevel: 3, attempted: 3, correct: 0, outcome: "access_barrier", createdAt: new Date(t0 + 5000) },
  ]);
  await db.insert(adaptiveLessonPlans).values([
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: randomUUID(), subjectId: "Mathematics", tutorKey: "nova", plannerVersion: "test/1", targetStandard: { standardCode: "AIVO.MATH.3.NF.1", targetGrade: "3", lessonObjective: "old objective" }, accessPlan: {}, scaffoldStart: 1, createdAt: new Date(t0) },
    { tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId, subjectId: "Mathematics", tutorKey: "nova", plannerVersion: "test/1", targetStandard: { standardCode: "AIVO.MATH.3.NF.2", targetGrade: "3", lessonObjective: "compare fractions" }, accessPlan: {}, scaffoldStart: 2, createdAt: new Date(t0 + 2000) },
  ]);

  const { status, body } = await get(fam, `/api/learning/learners/${fam.learnerId}/progress-to-grade-level`);
  assert.equal(status, 200);
  assert.equal(body.learnerId, fam.learnerId);
  assert.equal(body.gradeBand, "3");

  const math = body.subjects.math;
  assert.ok(math, `math present: ${JSON.stringify(Object.keys(body.subjects))}`);
  assert.equal(math.gradeBand, "3");
  assert.equal(math.deliveryLevel, "1", "per-subject band beats the global delivery level");
  assert.equal(math.gapBands, 2, "grade 3 taught, presented at grade 1 → 2 bands");
  assert.deepEqual(math.counts, {
    masteredIndependent: 1,
    masteredWithSupport: 1,
    emerging: 0, // m2 moved on — latest outcome wins
    prerequisiteGap: 1,
    accessBarrier: 0,
    notAssessed: 0,
  });
  assert.equal(math.distinctSkills, 3);
  assert.equal(math.latestTargetStandard.standardCode, "AIVO.MATH.3.NF.2", "latest plan's target wins");
  assert.ok(typeof math.lastEvidenceAt === "string");

  const reading = body.subjects.reading;
  assert.ok(reading);
  assert.equal(reading.deliveryLevel, "2", "no per-subject band → global delivery level");
  assert.equal(reading.gapBands, 1);
  assert.equal(reading.counts.emerging, 1);
  assert.equal(reading.counts.accessBarrier, 1);
  assert.equal(reading.latestTargetStandard, null);

  // ?subject= filters to one canonical key (any producer vocabulary).
  const only = await get(fam, `/api/learning/learners/${fam.learnerId}/progress-to-grade-level?subject=Mathematics`);
  assert.equal(only.status, 200);
  assert.deepEqual(Object.keys(only.body.subjects), ["math"]);
  // A placed-but-unpracticed subject still answers with bands and zero counts.
  const science = await get(fam, `/api/learning/learners/${fam.learnerId}/progress-to-grade-level?subject=science`);
  assert.equal(science.status, 200);
  assert.equal(science.body.subjects.science.distinctSkills, 0);
  assert.equal(science.body.subjects.science.gapBands, 1, "falls back to the global delivery level");
  // Unknown subject vocab that cannot canonicalize at all → 400.
  const bad = await get(fam, `/api/learning/learners/${fam.learnerId}/progress-to-grade-level?subject=%20`);
  assert.equal(bad.status, 400);
});

test("access-plan: resolved live via the planner; 422 when the grade is unresolvable", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { status, body } = await get(fam, `/api/learning/learners/${fam.learnerId}/access-plan?tutor=nova`);
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.learnerId, fam.learnerId);
  assert.equal(body.tutorSlug, "nova");
  assert.equal(body.targets.ok, true);
  assert.equal(body.targets.gradeTarget, "3");
  assert.equal(body.targets.deliveryLevel, "3");
  assert.ok(body.accessPlan && typeof body.accessPlan === "object", "access plan resolved");
  assert.ok(typeof body.scaffoldRung === "number");
  assert.ok(Array.isArray(body.prerequisiteBridge));
  assert.ok("curriculumTarget" in body);
  if (body.curriculumTarget) {
    assert.equal(body.curriculumTarget.targetGrade, "3", "the anchor is never lowered");
  }

  // Default tutor is nova; unknown tutor is a 404, not a guess.
  const dflt = await get(fam, `/api/learning/learners/${fam.learnerId}/access-plan`);
  assert.equal(dflt.status, 200);
  assert.equal(dflt.body.tutorSlug, "nova");
  const unknown = await get(fam, `/api/learning/learners/${fam.learnerId}/access-plan?tutor=not-a-tutor`);
  assert.equal(unknown.status, 404);

  // No resolvable grade anywhere → explicit 422 (never a wrong-grade plan).
  const { learners, brainStates } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const ungraded = await seedFamily();
  await db.update(learners).set({ gradeLevel: null, curriculumAlignment: {} }).where(eq(learners.id, ungraded.learnerId));
  await db.update(brainStates).set({ curriculumAlignment: {} }).where(eq(brainStates.learnerId, ungraded.learnerId));
  const unresolvable = await get(ungraded, `/api/learning/learners/${ungraded.learnerId}/access-plan?tutor=nova`);
  assert.equal(unresolvable.status, 422);
  assert.equal(unresolvable.body.error, "grade_unresolvable");
});

/** An approved governing profile revision whose access/cognitive profile changes the plan. */
async function approveProfileRevision(fam: Family) {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  await db.insert(learnerAdaptiveProfiles).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    profileVersion: 1,
    enrolledGrade: "3",
    targetCurriculumGrade: "3",
    accessProfile: { choiceCountMax: 2, requiresReadAloud: true, instructionChunkSize: "short" },
    cognitiveProfile: { attentionEnduranceMinutes: 6, workingMemorySupport: "high" },
    reviewStatus: "approved",
    accommodations: [{ accommodation: "read_aloud", required: true, source: "iep" }],
  } as any);
}

test("access-plan (D-C): the preview resolves with the governing profile — equal to the plan prepare serves", { skip: SKIP }, async () => {
  const { learnerProfiles, adaptiveLessonPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily();
  // prepare (lesson mode) requires a completed baseline.
  await db.update(learnerProfiles).set({ baselineCompletedAt: new Date() }).where(eq(learnerProfiles.learnerId, fam.learnerId));
  await approveProfileRevision(fam);

  const preview = await get(fam, `/api/learning/learners/${fam.learnerId}/access-plan?tutor=nova`);
  assert.equal(preview.status, 200, JSON.stringify(preview.body));

  const prep = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true },
  });
  assert.equal(prep.statusCode, 200, prep.body);
  const sessionId = prep.json().sessionId as string;
  const [planRow] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, sessionId));
  assert.ok(planRow, "prepare persisted its plan");

  // The approved revision really shaped the plan prepare served…
  assert.equal(planRow.accessPlan.choiceCount, 2, "choiceCountMax from the approved access profile");
  assert.equal(planRow.accessPlan.audioSupport, true, "requiresReadAloud / required read_aloud");
  // …and the preview is that same plan, not a brain-only resolution.
  assert.deepEqual(preview.body.accessPlan, planRow.accessPlan, "preview access plan === the plan prepare used");
});

test("access-plan (D-C): fails closed — 503 when the governing profile is unreadable, 409 when its authority is withdrawn", { skip: SKIP }, async () => {
  const { consents } = await import("@aivo/db");
  const fam = await seedFamily();
  await approveProfileRevision(fam);
  await db.insert(consents).values({ tenantId: fam.tenantId, subjectId: fam.learnerId, consentType: "child_data_collection", granted: false } as any);
  const withdrawn = await get(fam, `/api/learning/learners/${fam.learnerId}/access-plan?tutor=nova`);
  assert.equal(withdrawn.status, 409, JSON.stringify(withdrawn.body));
  assert.equal(withdrawn.body.code, "profile_authority_withdrawn");
  assert.equal(withdrawn.body.reason, "consent_withdrawn");
  assert.equal(withdrawn.body.accessPlan, undefined, "no plan is resolved without governing authority");

  // An unreadable governing profile (the read fails, and fails its retry)
  // is a typed retryable 503 — never a plan missing its required
  // accommodations. The outage is simulated on a db handle whose reads of
  // learner_adaptive_profiles throw (the ws5-mobile-read-states pattern).
  const dbmod = await import("@aivo/db");
  const failingDb = new Proxy(db, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "select") {
        return (...args: unknown[]) => {
          const builder = value.apply(target, args);
          return new Proxy(builder, {
            get(b, p, r) {
              const v = Reflect.get(b, p, r);
              if (p === "from") {
                return (table: unknown, ...rest: unknown[]) => {
                  if (table === dbmod.learnerAdaptiveProfiles) throw new Error("simulated read outage");
                  return v.call(b, table, ...rest);
                };
              }
              return typeof v === "function" ? v.bind(b) : v;
            },
          });
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerAdaptiveRoutes } = await import("../src/routes/adaptive.js");
  const brokenApp = Fastify({ logger: false });
  registerAuthHook(brokenApp);
  registerAdaptiveRoutes(brokenApp, failingDb);
  await brokenApp.ready();
  try {
    const other = await seedFamily();
    const res = await brokenApp.inject({
      method: "GET",
      url: `/api/learning/learners/${other.learnerId}/access-plan?tutor=nova`,
      headers: { authorization: `Bearer ${other.parentToken}` },
    });
    const body = res.json();
    assert.equal(res.statusCode, 503, JSON.stringify(body));
    assert.equal(body.code, "profile_temporarily_unavailable");
    assert.equal(body.retryable, true);
    assert.equal(body.accessPlan, undefined, "no plan is resolved without its required accommodations");
  } finally {
    await brokenApp.close();
  }
});

test("scoping: a stranger tenant's token and an unknown learner get 404; no token 401", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await seedExplainability(fam, 1);
  const stranger = await seedFamily(); // different tenant entirely

  for (const path of [
    `/api/learning/learners/${fam.learnerId}/adaptation-explainability`,
    `/api/learning/learners/${fam.learnerId}/progress-to-grade-level`,
    `/api/learning/learners/${fam.learnerId}/access-plan?tutor=nova`,
  ]) {
    const forbidden = await get(fam, path, stranger.parentToken);
    assert.equal(forbidden.status, 404, `${path} must reject a cross-tenant token`);
    assert.deepEqual(forbidden.body, { error: "not_found" });
  }

  const missing = await get(fam, `/api/learning/learners/${randomUUID()}/adaptation-explainability`);
  assert.equal(missing.status, 404);

  const anon = await app.inject({
    method: "GET",
    url: `/api/learning/learners/${fam.learnerId}/adaptation-explainability`,
  });
  assert.equal(anon.statusCode, 401);
});

test("mastery-evidence (BD-02): scoped rows with support/bridge/version fields; filters honored", { skip: SKIP }, async () => {
  const { adaptiveMasteryEvidence } = await import("@aivo/db");
  const fam = await seedFamily();
  const stranger = await seedFamily();
  const sessionId = randomUUID();
  await db.insert(adaptiveMasteryEvidence).values([
    {
      tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId,
      subjectKey: "math", skillId: "math.b1", standardCode: null, targetGrade: "3",
      supportLevel: 2, attempted: 4, correct: 3, hintsUsed: 2, inputMode: "voice",
      outcome: "mastered_with_support", profileVersion: 2, observedStateVersion: 5,
      sourceSurface: "mobile_lesson_shell",
    },
    {
      tenantId: fam.tenantId, learnerId: fam.learnerId, lessonSessionId: sessionId,
      subjectKey: "reading", skillId: "reading.s1", standardCode: "AIVO.ELA.3.1",
      targetGrade: "3", supportLevel: 0, attempted: 5, correct: 5,
      outcome: "mastered_independent",
    },
  ]);

  const all = await get(fam, `/api/learning/learners/${fam.learnerId}/mastery-evidence`);
  assert.equal(all.status, 200);
  assert.equal(all.body.evidence.length, 2);
  const bridge = all.body.evidence.find((r: any) => r.skillId === "math.b1");
  // The full evidence contract travels: bridge flag, support rung, REAL
  // hints, captured input mode, and the exact versions that shaped it.
  assert.equal(bridge.isBridgeSkill, true);
  assert.equal(bridge.supportLevel, 2);
  assert.equal(bridge.hintsUsed, 2);
  assert.equal(bridge.inputMode, "voice");
  assert.equal(bridge.profileVersion, 2);
  assert.equal(bridge.observedStateVersion, 5);
  assert.equal(bridge.sourceSurface, "mobile_lesson_shell");

  const filtered = await get(
    fam,
    `/api/learning/learners/${fam.learnerId}/mastery-evidence?subject=reading`,
  );
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.evidence.length, 1);
  assert.equal(filtered.body.evidence[0].isBridgeSkill, false);

  // Learner-scoped like every adaptive read: cross-tenant token → 404.
  const forbidden = await get(
    fam,
    `/api/learning/learners/${fam.learnerId}/mastery-evidence`,
    stranger.parentToken,
  );
  assert.equal(forbidden.status, 404);
});
