/**
 * Profile Visibility & Recap pack — required supports, delivery claims and
 * safe-boundary reconciliation, against a real Postgres (same harness as
 * lesson-explainer.test.ts).
 *
 *   P01  an approved revision's REQUIRED support reaches the renderer even when
 *        the brain copy lacks it; plan, contract (v2) and ledger carry it;
 *   P02  no approved profile → honest none_on_file plan, no required supports;
 *   P06  the access-plan floor keeps the required support at an independent rung;
 *   P07  a required support the client declares it cannot deliver → recoverable
 *        `support_unavailable`, no session; an adult attestation is an approved
 *        equivalent;
 *   §5   a client delivery claim is validated against the plan; a REQUIRED
 *        support reported unavailable makes graded answers access barriers —
 *        recorded, never scored, learner kept on the step — until restored;
 *   P12  a newer approved revision is reconciled at the safe boundary: support
 *        revision bumped, new required render flags applied, work preserved;
 *   P13  an attempt carrying an older revision pin stays attributable to it.
 *
 * Writes id-normalized server fixtures for the frontend handoff when
 * AIVO_WRITE_HANDOFF_FIXTURES=1.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { writeFixture } from "./helpers/handoff-fixtures.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

interface Family {
  tenantId: string;
  learnerId: string;
  parentId: string;
  parentToken: string;
  learnerToken: string;
}

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seedFamily(opts: { brainAccommodations?: string[]; grade?: string } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `pv-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "PV Parent", email: `pv-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "PV Learner", email: `pv-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "PV Learner", gradeLevel: opts.grade ?? "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: opts.brainAccommodations ?? [],
    curriculumAlignment: { grade_band: opts.grade ?? "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  const learnerToken = await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" });
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, parentToken, learnerToken };
}

async function approveRevision(fam: Family, version: number, accommodations: Array<{ accommodation: string; required: boolean; source?: string }>) {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  const [row] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      profileVersion: version,
      enrolledGrade: "3",
      targetCurriculumGrade: "3",
      accessProfile: {},
      cognitiveProfile: {},
      reviewStatus: "approved",
      accommodations,
    } as any)
    .returning();
  return row;
}

async function call(fam: Family, method: string, url: string, payload?: unknown, token?: string) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token ?? fam.parentToken}` }, ...(payload !== undefined ? { payload } : {}) });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
}

const prepare = (fam: Family, extra: Record<string, unknown> = {}, token?: string) =>
  call(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", ...extra }, token);

async function planRow(sessionId: string) {
  const { adaptiveLessonPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, sessionId));
  return row;
}

async function sessionShell(sessionId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row?.sessionData as any)?.lessonShell ?? null;
}

/** Advance through ungraded steps to the first graded step; returns its id. */
async function firstGradedStep(fam: Family, sessionId: string, lesson: any): Promise<string> {
  const ungraded = new Set(["welcome", "checkin", "teach", "reflect", "intake"]);
  for (const step of lesson.steps) {
    if (!ungraded.has(step.kind)) return step.id;
    const r = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id,
      response: step.kind === "checkin" ? { choiceIndex: 0 } : { acknowledged: true },
      clientEventId: `adv-${step.id}-${Math.random().toString(16).slice(2, 8)}`,
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  throw new Error("no graded step");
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

test("P01: a required support on the governing revision reaches the renderer, the contract, the plan and the ledger", { skip: SKIP }, async () => {
  const fam = await seedFamily({ brainAccommodations: [] });
  const revision = await approveRevision(fam, 1, [
    { accommodation: "read_aloud", required: true, source: "iep" },
    { accommodation: "large_text", required: false, source: "parent" },
  ]);
  const r = await prepare(fam, { clientCapabilities: { tts: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, "ready");
  // The brain copy had NO read_aloud: the renderer still gets it.
  assert.equal(r.body.renderProfile.readAloudAuto, true);
  assert.ok(r.body.renderProfile.supports.includes("Read aloud"));
  const s = r.body.supports;
  assert.equal(s.governingProfileStatus, "approved");
  assert.equal(s.readiness.status, "ready");
  const ra = s.supports.find((x: any) => x.key === "read_aloud");
  assert.deepEqual({ level: ra.level, fadeable: ra.fadeable, state: ra.state, verification: ra.verification, taskValidity: ra.taskValidity }, {
    level: "required",
    fadeable: false,
    state: "available",
    verification: "client_declared",
    taskValidity: "valid",
  });
  // Learner payload never carries authority or raw tokens.
  assert.equal(JSON.stringify(s).includes("iep"), false);
  const plan = await planRow(r.body.sessionId);
  assert.equal(plan.instructionContract.contractVersion, "lesson-instruction-contract/2");
  assert.deepEqual(plan.instructionContract.supports.requirements.find((x: any) => x.key === "read_aloud").authorities, ["iep"]);
  assert.equal(plan.supportReadiness.status, "ready");
  assert.equal(plan.accessPlan.audioSupport, true);
  const shell = await sessionShell(r.body.sessionId);
  assert.equal(shell.supportLedger.revision, 1);
  assert.equal(shell.supportLedger.profileRevisionId, revision.id);
  assert.equal(shell.governingProfileRevisionId, revision.id);
  writeFixture("prepare.ready.required-read-aloud", r.body.supports);
});

test("P01/§3: an undeclared client capability is recorded as unverified, never claimed delivered", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, 1, [{ accommodation: "read_aloud", required: true, source: "iep" }]);
  const r = await prepare(fam);
  assert.equal(r.body.status, "ready");
  assert.equal(r.body.supports.readiness.status, "ready_unverified");
  assert.deepEqual(r.body.supports.capabilityReportRequested, ["tts"]);
  const plan = await planRow(r.body.sessionId);
  assert.equal(plan.contractConformance.checks.find((c: any) => c.check === "required_support").verdict, "unresolved");
  writeFixture("prepare.ready.unverified-capability", r.body.supports);
});

test("P02: no approved profile is an honest none_on_file plan with no required supports", { skip: SKIP }, async () => {
  const fam = await seedFamily({ brainAccommodations: ["large_text"] });
  const r = await prepare(fam);
  assert.equal(r.body.status, "ready");
  assert.equal(r.body.profileStatus, "none_on_file");
  assert.equal(r.body.supports.governingProfileStatus, "none_on_file");
  assert.equal(r.body.supports.supports.some((x: any) => x.level === "required"), false);
  assert.ok(r.body.supports.supports.some((x: any) => x.key === "large_text" && x.level === "recommended"));
  writeFixture("prepare.ready.none-on-file", { profileStatus: r.body.profileStatus, supports: r.body.supports });
});

test("P07: a required support the client cannot deliver is a recoverable support_unavailable (no session); an adult attestation is an approved equivalent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, 1, [{ accommodation: "read_aloud", required: true, source: "iep" }]);
  const { lessonSessions } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const count = async () => Number((await db.select({ n: sql<number>`count(*)` }).from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId)))[0].n);
  const before = await count();
  const blocked = await prepare(fam, { clientCapabilities: { tts: false } });
  assert.equal(blocked.status, 200);
  assert.equal(blocked.body.status, "support_unavailable");
  assert.equal(blocked.body.sessionId, undefined);
  assert.equal(blocked.body.supports.readiness.status, "blocked_recoverable");
  assert.deepEqual(blocked.body.supports.readiness.recoveryActions, ["retry", "adult_attest_support", "save_and_exit"]);
  assert.equal(await count(), before, "no half-served session");
  writeFixture("prepare.support-unavailable", blocked.body);

  // A learner token cannot attest; an adult can.
  const learnerTry = await prepare(fam, { clientCapabilities: { tts: false }, supportAttestations: ["read_aloud"] }, fam.learnerToken);
  assert.equal(learnerTry.body.status, "support_unavailable");
  const attested = await prepare(fam, { clientCapabilities: { tts: false }, supportAttestations: ["read_aloud"] });
  assert.equal(attested.body.status, "ready");
  assert.equal(attested.body.supports.readiness.status, "ready_with_equivalent");
  const ra = attested.body.supports.supports.find((x: any) => x.key === "read_aloud");
  assert.equal(ra.route, "adult_provided");
  assert.equal(ra.verification, "adult_attested");
  writeFixture("prepare.ready.adult-attested-equivalent", attested.body.supports);
});

test("§5: a required support reported unavailable makes graded answers access barriers until restored", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, 1, [{ accommodation: "read_aloud", required: true, source: "iep" }]);
  const r = await prepare(fam, { clientCapabilities: { tts: true } });
  assert.equal(r.body.status, "ready");
  const sessionId = r.body.sessionId;
  const revision = r.body.supports.revision;
  const stepId = await firstGradedStep(fam, sessionId, r.body.lesson);

  // Claims are validated against the plan.
  const unknown = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/support-delivery`, { supportKey: "calculator", state: "used", supportsRevision: revision, clientEventId: "sd-unknown" });
  assert.equal(unknown.status, 409);
  assert.equal(unknown.body.code, "support_not_in_plan");
  const missingCause = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/support-delivery`, { supportKey: "read_aloud", state: "unavailable", supportsRevision: revision, clientEventId: "sd-nocause" });
  assert.equal(missingCause.status, 400);

  const down = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/support-delivery`, { supportKey: "read_aloud", state: "unavailable", cause: "tts_failed", stepId, supportsRevision: revision, clientEventId: "sd-down-1", surface: "web" });
  assert.equal(down.status, 200, JSON.stringify(down.body));
  assert.deepEqual(down.body.activeBarriers, ["read_aloud"]);
  assert.equal(down.body.recovery.state, "support_unavailable");
  assert.equal(down.body.recovery.workPreserved, true);
  writeFixture("support-delivery.unavailable", down.body);
  const dup = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/support-delivery`, { supportKey: "read_aloud", state: "unavailable", cause: "tts_failed", stepId, supportsRevision: revision, clientEventId: "sd-down-1" });
  assert.equal(dup.body.duplicate, true);

  const shellBefore = await sessionShell(sessionId);
  const barrierAnswer = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId, response: { choiceIndex: 1 }, clientEventId: "ans-barrier-1" });
  assert.equal(barrierAnswer.status, 200, JSON.stringify(barrierAnswer.body));
  assert.equal(barrierAnswer.body.result, "recorded");
  assert.equal(barrierAnswer.body.validity, "access_barrier");
  assert.equal(barrierAnswer.body.countsTowardMastery, false);
  assert.equal(barrierAnswer.body.masteryDelta, 0);
  assert.equal(barrierAnswer.body.advance, false);
  assert.deepEqual(barrierAnswer.body.accessBarrier, { supportKeys: ["read_aloud"] });
  writeFixture("answer.access-barrier", barrierAnswer.body);
  const shellAfter = await sessionShell(sessionId);
  assert.equal(shellAfter.state.stepIndex, shellBefore.state.stepIndex, "learner stays on the step");
  assert.equal(shellAfter.state.outcomes.length, shellBefore.state.outcomes.length, "no outcome recorded against the learner");
  // Replay of the same key is idempotent.
  const replay = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId, response: { choiceIndex: 1 }, clientEventId: "ans-barrier-1" });
  assert.equal(replay.body.result, "recorded");
  const { accessBarrierEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const barriers = await db.select().from(accessBarrierEvents).where(eq(accessBarrierEvents.sessionId, sessionId));
  assert.ok(barriers.some((b: any) => b.barrierKind === "device-failure" && b.excludedEvidenceIds.includes("ans-barrier-1")));

  const restored = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/support-delivery`, { supportKey: "read_aloud", state: "restored", supportsRevision: revision, clientEventId: "sd-up-1" });
  assert.deepEqual(restored.body.activeBarriers, []);
  const scored = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId, response: { choiceIndex: 0 }, clientEventId: "ans-after-1" });
  assert.notEqual(scored.body.result, "recorded");
  assert.notEqual(scored.body.validity, "access_barrier");
});

test("P12/P13: a newer approved revision is reconciled at the safe boundary; older attempts stay attributable", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const rev1 = await approveRevision(fam, 1, [{ accommodation: "read_aloud", required: true, source: "iep" }]);
  const r = await prepare(fam, { clientCapabilities: { tts: true } });
  assert.equal(r.body.status, "ready");
  const sessionId = r.body.sessionId;
  assert.equal(r.body.renderProfile.chunking, false);

  // Same profile → nothing changes.
  const same = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/reconcile`, {});
  assert.equal(same.status, 200, JSON.stringify(same.body));
  assert.equal(same.body.profileRevisionChanged, false);
  assert.equal(same.body.supports.revision, 1);

  const rev2 = await approveRevision(fam, 2, [
    { accommodation: "read_aloud", required: true, source: "iep" },
    { accommodation: "chunking", required: true, source: "therapist" },
  ]);
  const rec = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/reconcile`, { clientCapabilities: { tts: true } });
  assert.equal(rec.status, 200, JSON.stringify(rec.body));
  assert.equal(rec.body.profileRevisionChanged, true);
  assert.equal(rec.body.supports.revision, 2);
  assert.equal(rec.body.workPreserved, true);
  assert.ok(rec.body.supports.supports.some((x: any) => x.key === "chunking" && x.level === "required"));
  writeFixture("reconcile.revised-profile", rec.body);
  const shell = await sessionShell(sessionId);
  assert.equal(shell.renderProfile.chunking, true);
  assert.equal(shell.governingProfileRevisionId, rev2.id);
  assert.notEqual(rev1.id, rev2.id);

  // An old offline attempt made under revision 1 stays attributable.
  const stepId = await firstGradedStep(fam, sessionId, r.body.lesson);
  const old = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId,
    response: { choiceIndex: 0 },
    clientEventId: "ans-offline-old",
    pins: { supportsRevision: 1, profileRevisionId: rev1.id },
  });
  assert.equal(old.status, 200, JSON.stringify(old.body));
  writeFixture("answer.offline-stale-revision-pin", { request: { pins: { supportsRevision: 1, profileRevisionId: rev1.id } }, response: old.body });
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [attempt] = await db.select().from(lessonShellEvents).where(and(eq(lessonShellEvents.lessonSessionId, sessionId), eq(lessonShellEvents.clientEventId, "ans-offline-old")));
  assert.equal(attempt.payload.staleRevision, true);
  assert.deepEqual(attempt.payload.pins, { supportsRevision: 1, profileRevisionId: rev1.id });
  assert.equal(attempt.payload.servedUnder.supportsRevision, 2);

  // A delivery claim made under the old plan revision is recorded, not applied.
  const stale = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/support-delivery`, { supportKey: "read_aloud", state: "unavailable", cause: "tts_failed", supportsRevision: 1, clientEventId: "sd-stale" });
  assert.equal(stale.body.stale, true);
  assert.deepEqual(stale.body.activeBarriers, []);
  writeFixture("support-delivery.stale-revision", stale.body);
});

test("P03: withdrawn consent stops reconciliation of new processing (work preserved)", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await approveRevision(fam, 1, [{ accommodation: "read_aloud", required: true, source: "iep" }]);
  const r = await prepare(fam, { clientCapabilities: { tts: true } });
  const { consents } = await import("@aivo/db");
  await db.insert(consents).values({ subjectId: fam.learnerId, consentType: "child_data_collection", granted: false, tenantId: fam.tenantId } as any).catch(async () => {
    // Column set differs across deployments; fall back to the minimal shape.
    await db.insert(consents).values({ subjectId: fam.learnerId, consentType: "child_data_collection", granted: false } as any);
  });
  const rec = await call(fam, "POST", `/api/learning/lesson-shell/${r.body.sessionId}/reconcile`, {});
  assert.equal(rec.status, 409);
  assert.equal(rec.body.code, "profile_authority_withdrawn");
  assert.equal(rec.body.workPreserved, true);
  writeFixture("reconcile.authority-withdrawn", rec.body);
});
